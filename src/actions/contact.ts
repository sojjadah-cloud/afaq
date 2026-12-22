'use server'

import { query } from '@/lib/db'
import { revalidatePath } from 'next/cache'
import { getVerifiedSession } from '@/lib/session'
import { formText, isEmail, newId, tooLong } from '@/lib/validate'

async function isStaff() {
    const session = await getVerifiedSession()
    return session.isLoggedIn && (session.role === 'STAFF' || session.role === 'ADMIN')
}

export async function submitContactMessage(formData: FormData) {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return { error: 'Please log in to send a message' }

    const name = formText(formData, 'name')
    const email = formText(formData, 'email')
    const phone = formText(formData, 'phone')
    const subject = formText(formData, 'subject')
    const message = formText(formData, 'message')

    if (!name || !email || !subject || !message) {
        return { error: 'Please fill in all required fields' }
    }
    if (!isEmail(email)) return { error: 'Please enter a valid email address' }
    if (tooLong(name, 150) || tooLong(phone, 40) || tooLong(subject, 200) || tooLong(message, 5000)) {
        return { error: 'One of the fields is too long' }
    }

    try {
        const contactId = newId('contact')

        await query(
            `INSERT INTO contact_messages 
             (id, name, email, phone, subject, message, status, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, 'NEW', NOW())`,
            [contactId, name, email, phone || null, subject, message]
        )

        revalidatePath('/contact')
        return { success: true, message: 'Your message has been sent! We will get back to you soon.' }
    } catch (error) {
        console.error('Contact message error:', error)
        return { error: 'Failed to send message. Please try again.' }
    }
}

export async function getContactMessages() {
    if (!(await isStaff())) return []
    try {
        const messages = await query<any[]>(`
            SELECT * FROM contact_messages
            ORDER BY createdAt DESC
        `)
        return messages
    } catch (error) {
        console.error('Get contact messages error:', error)
        return []
    }
}

export async function updateContactStatus(messageId: string, status: 'READ' | 'REPLIED' | 'CLOSED') {
    if (!(await isStaff())) return { error: 'Not authorized' }
    if (!['READ', 'REPLIED', 'CLOSED'].includes(status)) return { error: 'Invalid status' }
    try {
        await query(
            'UPDATE contact_messages SET status = ?, updatedAt = NOW() WHERE id = ?',
            [status, messageId]
        )
        revalidatePath('/admin/requests')
        return { success: true }
    } catch (error) {
        console.error('Update contact status error:', error)
        return { error: 'Failed to update status' }
    }
}
