import { randomUUID } from 'crypto'

// Collision-free primary keys. Date.now() alone repeats when two writes land in
// the same millisecond, which made the second insert fail on its primary key.
export function newId(prefix: string): string {
    return `${prefix}_${randomUUID().replace(/-/g, '')}`
}

// Reads a trimmed text field from a form, or '' when it is missing.
export function formText(formData: FormData, name: string): string {
    const value = formData.get(name)
    return typeof value === 'string' ? value.trim() : ''
}

export function tooLong(value: string | null | undefined, max: number): boolean {
    return !!value && value.length > max
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmail(value: string): boolean {
    return value.length <= 191 && EMAIL.test(value)
}

// Only absolute http(s) links (or site-relative paths when allowRelative is set)
// are stored, so a staff-entered link can never become javascript: or data:.
export function isSafeUrl(value: string, allowRelative = false): boolean {
    if (allowRelative && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return true
    try {
        const url = new URL(value)
        return url.protocol === 'https:' || url.protocol === 'http:'
    } catch {
        return false
    }
}

export function isIsoDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return false
    const time = Date.parse(value.slice(0, 10))
    return !Number.isNaN(time)
}
