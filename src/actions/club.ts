'use server'

import { query } from '@/lib/db'
import { getVerifiedSession } from '@/lib/session'
import { revalidatePath } from 'next/cache'
import { formText, isEmail, newId, tooLong } from '@/lib/validate'

export async function submitClubRegistration(formData: FormData) {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return { error: 'Please log in to join the club' }

    const fullName = formText(formData, 'fullName')
    const email = formText(formData, 'email')
    const phone = formText(formData, 'phone')
    const militaryId = formText(formData, 'militaryId')
    const department = formText(formData, 'department')
    const yearLevel = formText(formData, 'yearLevel')
    const interests = formText(formData, 'interests')
    const motivation = formText(formData, 'motivation')

    if (!fullName || !email || !militaryId || !department) {
        return { error: 'Please fill in all required fields' }
    }
    if (!isEmail(email)) return { error: 'Please enter a valid email address' }
    if (tooLong(fullName, 150) || tooLong(phone, 40) || tooLong(militaryId, 40) || tooLong(department, 150) ||
        tooLong(yearLevel, 20) || tooLong(interests, 1000) || tooLong(motivation, 2000)) {
        return { error: 'One of the fields is too long' }
    }

    const pending = await query<{ n: number }[]>(
        "SELECT COUNT(*) AS n FROM club_registrations WHERE userId = ? AND status = 'PENDING'",
        [session.userId]
    )
    if (Number(pending[0]?.n) > 0) return { error: 'You already have a pending registration' }

    try {
        const registrationId = newId('reg')

        await query(
            `INSERT INTO club_registrations 
             (id, fullName, email, phone, militaryId, department, yearLevel, interests, motivation, userId, status, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NOW())`,
            [registrationId, fullName, email, phone || null, militaryId, department, yearLevel || null, interests || null, motivation || null, session.userId]
        )

        revalidatePath('/about')
        return { success: true, message: 'Your registration has been submitted! We will contact you soon.' }
    } catch (error) {
        console.error('Club registration error:', error)
        return { error: 'Failed to submit registration. Please try again.' }
    }
}

export async function getClubRegistrations() {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn || (session.role !== 'STAFF' && session.role !== 'ADMIN')) {
        return []
    }

    try {
        const registrations = await query<any[]>(`
            SELECT * FROM club_registrations
            ORDER BY createdAt DESC
        `)
        return registrations
    } catch (error) {
        console.error('Get registrations error:', error)
        return []
    }
}

export async function updateRegistrationStatus(registrationId: string, status: 'APPROVED' | 'REJECTED') {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn || (session.role !== 'STAFF' && session.role !== 'ADMIN')) {
        return { error: 'Not authorized' }
    }
    if (status !== 'APPROVED' && status !== 'REJECTED') return { error: 'Invalid status' }

    try {
        await query(
            'UPDATE club_registrations SET status = ?, updatedAt = NOW() WHERE id = ?',
            [status, registrationId]
        )
        revalidatePath('/about')
        revalidatePath('/admin')
        return { success: true }
    } catch (error) {
        console.error('Update registration error:', error)
        return { error: 'Failed to update registration' }
    }
}
