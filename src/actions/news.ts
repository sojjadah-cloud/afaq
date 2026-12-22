'use server'

import { query } from '@/lib/db'
import { getVerifiedSession } from '@/lib/session'
import { formText, isIsoDate, isSafeUrl, newId, tooLong } from '@/lib/validate'
import { revalidatePath } from 'next/cache'

export async function createNews(formData: FormData) {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return { error: 'Not authenticated' }
    if (session.role !== 'STAFF' && session.role !== 'ADMIN') {
        return { error: 'Not authorized. Only staff and admins can add news.' }
    }

    const title = formText(formData, 'title')
    const summary = formText(formData, 'summary')
    const type = formText(formData, 'type')
    const eventDate = formText(formData, 'eventDate')
    const imageUrl = formText(formData, 'imageUrl')
    const location = formText(formData, 'location')

    if (!title || !summary || !type) {
        return { error: 'Title, summary, and type are required' }
    }
    if (tooLong(title, 200) || tooLong(summary, 5000) || tooLong(location, 191) || tooLong(imageUrl, 500)) {
        return { error: 'One of the fields is too long' }
    }
    if (imageUrl && !isSafeUrl(imageUrl, true)) return { error: 'The image link must be an http(s) address' }
    if (eventDate && !isIsoDate(eventDate)) return { error: 'Please enter a valid date' }

    try {
        const newsId = newId('news')

        await query(
            `INSERT INTO club_news (id, title, summary, imageUrl, type, eventDate, location, createdById, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [newsId, title, summary, imageUrl || null, type === 'ACHIEVEMENT' ? 'ACHIEVEMENT' : 'NEWS', eventDate || null, location || null, session.userId]
        )

        revalidatePath('/news')
        return { success: true, newsId }
    } catch (error) {
        console.error('Create news error:', error)
        return { error: 'Failed to create entry' }
    }
}

export async function deleteNews(newsId: string) {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return { error: 'Not authenticated' }
    if (session.role !== 'ADMIN') {
        return { error: 'Only admins can delete entries' }
    }

    try {
        await query('DELETE FROM club_news WHERE id = ?', [newsId])
        revalidatePath('/news')
        return { success: true }
    } catch (error) {
        console.error('Delete news error:', error)
        return { error: 'Failed to delete entry' }
    }
}
