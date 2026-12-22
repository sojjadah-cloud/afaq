'use server'

import { query, transaction } from '@/lib/db'
import { getSession } from '@/lib/auth'
import bcrypt from 'bcrypt'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { RowDataPacket } from '@/lib/types'
import { randomBytes } from 'crypto'
import { newId } from '@/lib/validate'
import { getT } from '@/i18n/server'

interface User extends RowDataPacket {
    id: string
    militaryId: string
    email: string
    password: string
    role: string
    isActive: number
    sessionVersion: number
}

// ---------------------------------------------------------------- brute-force protection
// Failures are counted per (account + client IP) and per client IP. Locking an
// account for everyone after 5 failures let anyone lock out a person whose
// military ID they knew; now only the IP doing the guessing is slowed down.
const MAX_ATTEMPTS_PER_ACCOUNT = 5
const MAX_ATTEMPTS_PER_IP = 20
const LOCK_MS = 15 * 60 * 1000
const MAX_TRACKED = 10_000
const failures = new Map<string, { count: number; lockedUntil: number; firstAt: number }>()

function lockedFor(key: string) {
    const entry = failures.get(key)
    if (!entry) return 0
    const now = Date.now()
    if ((entry.lockedUntil && entry.lockedUntil <= now) || (!entry.lockedUntil && now - entry.firstAt > LOCK_MS)) {
        failures.delete(key)
        return 0
    }
    return Math.max(0, entry.lockedUntil - now)
}

function recordFailure(key: string, limit: number) {
    if (failures.size >= MAX_TRACKED) {
        // Keep memory bounded: drop expired entries, then the oldest ones.
        for (const k of failures.keys()) lockedFor(k)
        while (failures.size >= MAX_TRACKED) failures.delete(failures.keys().next().value as string)
    }
    const entry = failures.get(key) || { count: 0, lockedUntil: 0, firstAt: Date.now() }
    entry.count += 1
    if (entry.count >= limit) entry.lockedUntil = Date.now() + LOCK_MS
    failures.set(key, entry)
}

// The client address as seen by the platform's proxy. The proxy appends the
// real peer address to X-Forwarded-For, so the right-most entry is the one it
// vouches for; anything to its left was sent by the client and can be forged.
async function clientIp() {
    const h = await headers()
    const forwarded = (h.get('x-forwarded-for') || '').split(',').map(p => p.trim()).filter(Boolean)
    return forwarded[forwarded.length - 1] || h.get('x-real-ip') || 'local'
}

// bcrypt work is done even for unknown accounts so response time doesn't reveal which IDs exist.
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 10)

function homeFor(role: string) {
    if (role === 'ADMIN') return '/admin'
    if (role === 'STAFF') return '/staff'
    return '/'
}

// Only allow returning to a path on this site. Browsers treat "\\" like "/", so
// "/\\evil.example" would leave the site; control characters are rejected too.
function safeNext(next: string | null) {
    if (!next || next.length > 500 || !next.startsWith('/') || next.startsWith('//')) return null
    if (/[\\\u0000-\u001f\u007f]/.test(next)) return null
    try {
        const base = 'http://afaq.local'
        const url = new URL(next, base)
        if (url.origin !== base || url.pathname.startsWith('/login')) return null
        return url.pathname + url.search + url.hash
    } catch {
        return null
    }
}

export async function loginUser(formData: FormData) {
    const identifier = String(formData.get('militaryId') || '').trim()
    const password = String(formData.get('password') || '')
    const next = safeNext(formData.get('next') as string | null)

    if (!identifier || !password) {
        return { error: 'Enter your military ID and password' }
    }

    const ip = await clientIp()
    const accountKey = `id:${identifier.toLowerCase()}|ip:${ip}`
    const ipKey = `ip:${ip}`
    const wait = Math.max(lockedFor(accountKey), lockedFor(ipKey))
    if (wait > 0) {
        const { t } = await getT()
        return { error: t('Too many failed attempts. Try again in {n} minutes.', { n: Math.ceil(wait / 60000) }) }
    }

    try {
        const users = await query<User[]>(
            // Military IDs such as A-1001 are matched regardless of letter case: phone
            // keyboards often type the first letter in lower case.
            'SELECT * FROM users WHERE upper(militaryId) = upper(?) OR lower(email) = lower(?) LIMIT 1',
            [identifier, identifier]
        )
        const user = users[0]
        // Passwords copied from a message often pick up a stray space at either end.
        let valid = await bcrypt.compare(password, user?.password || DUMMY_HASH)
        if (!valid && user && password.trim() !== password && password.trim()) {
            valid = await bcrypt.compare(password.trim(), user.password)
        }

        if (!user || !valid) {
            recordFailure(accountKey, MAX_ATTEMPTS_PER_ACCOUNT)
            recordFailure(ipKey, MAX_ATTEMPTS_PER_IP)
            return { error: 'Incorrect military ID or password' }
        }
        if (!user.isActive) {
            return { error: 'This account has been deactivated. Please contact the club administrator.' }
        }

        failures.delete(accountKey)

        const session = await getSession()
        session.userId = user.id
        session.militaryId = user.militaryId
        session.email = user.email
        session.role = user.role
        session.sessionVersion = Number(user.sessionVersion) || 0
        session.isLoggedIn = true
        await session.save()

        return { success: true, redirectTo: next || homeFor(user.role) }
    } catch (error) {
        console.error('Login error:', error)
        return { error: 'An error occurred during login. Please try again.' }
    }
}

export async function logoutUser() {
    const session = await getSession()
    session.destroy()
    redirect('/login')
}

export async function getDepartmentsAndProgrammes() {
    try {
        const departments = await query<RowDataPacket[]>('SELECT id, name, code FROM departments ORDER BY name')
        const programmes = await query<RowDataPacket[]>('SELECT id, name, code, departmentId FROM programmes ORDER BY name')
        return { departments, programmes }
    } catch (error) {
        console.error('Get departments error:', error)
        return { departments: [], programmes: [] }
    }
}

export async function registerUser(formData: FormData) {
    const militaryId = String(formData.get('militaryId') || '').trim()
    const email = String(formData.get('email') || '').trim().toLowerCase()
    const password = String(formData.get('password') || '')
    const confirmPassword = String(formData.get('confirmPassword') || '')
    const fullName = String(formData.get('fullName') || '').trim()
    const departmentId = String(formData.get('departmentId') || '')
    const programmeId = String(formData.get('programmeId') || '')
    const yearLevel = String(formData.get('yearLevel') || '')

    if (!militaryId || !email || !password || !fullName || !departmentId || !programmeId) {
        return { error: 'All required fields must be filled in' }
    }
    if (!/^[A-Za-z0-9-]{3,20}$/.test(militaryId)) {
        return { error: 'Military ID can only contain letters, numbers and dashes' }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { error: 'Please enter a valid email address' }
    }
    if (fullName.length < 3 || fullName.length > 100) {
        return { error: 'Please enter your full name' }
    }
    const passwordError = checkPasswordStrength(password)
    if (passwordError) return { error: passwordError }
    if (password !== confirmPassword) {
        return { error: 'Passwords do not match' }
    }
    if (yearLevel && !['Level 1', 'Level 2', 'Level 3', 'Level 4', 'Graduate'].includes(yearLevel)) {
        return { error: 'Choose a valid year level' }
    }

    try {
        const existing = await query<User[]>('SELECT id FROM users WHERE upper(militaryId) = upper(?) OR lower(email) = ?', [militaryId, email])
        if (existing.length > 0) {
            return { error: 'An account with this military ID or email already exists' }
        }
        const programme = await query<RowDataPacket[]>('SELECT id FROM programmes WHERE id = ? AND departmentId = ?', [programmeId, departmentId])
        if (programme.length === 0) {
            return { error: 'Please choose a programme from your department' }
        }

        const hashedPassword = await bcrypt.hash(password, 10)
        const userId = newId('usr')

        // The account and its profile are created together, and the duplicate
        // check is repeated inside the transaction so two simultaneous sign-ups
        // with the same ID cannot both succeed.
        const created = transaction(tx => {
            const taken = tx.get('SELECT id FROM users WHERE upper(militaryId) = upper(?) OR lower(email) = ?', [militaryId, email])
            if (taken) return false
            tx.run(
                `INSERT INTO users (id, militaryId, email, password, role, isActive, sessionVersion, createdAt, updatedAt)
                 VALUES (?, ?, ?, ?, 'STUDENT', 1, 0, NOW(), NOW())`,
                [userId, militaryId, email, hashedPassword]
            )
            tx.run(
                `INSERT INTO student_profiles (id, userId, fullName, departmentId, programmeId, yearLevel, createdAt, updatedAt)
                 VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
                [newId('sp'), userId, fullName, departmentId, programmeId, yearLevel || null]
            )
            return true
        })
        if (!created) {
            return { error: 'An account with this military ID or email already exists' }
        }

        const session = await getSession()
        session.userId = userId
        session.militaryId = militaryId
        session.email = email
        session.role = 'STUDENT'
        session.sessionVersion = 0
        session.isLoggedIn = true
        await session.save()

        try {
            await query(
                `INSERT INTO audit_logs (id, userId, action, tableName, recordId, newData, createdAt)
                 VALUES (?, ?, ?, ?, ?, ?, NOW())`,
                [newId('log'), userId, 'USER_REGISTERED', 'users', userId, JSON.stringify({ militaryId, fullName, departmentId })]
            )
        } catch { /* audit log is non-critical */ }

        return { success: true }
    } catch (error) {
        console.error('Registration error:', error)
        return { error: 'An error occurred during registration' }
    }
}

function checkPasswordStrength(password: string): string | null {
    if (password.length < 8) return 'Password must be at least 8 characters'
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must contain both letters and numbers'
    return null
}
