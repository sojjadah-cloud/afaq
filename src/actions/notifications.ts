'use server'

import { query } from '@/lib/db'
import { getVerifiedSession } from '@/lib/session'
import { revalidatePath } from 'next/cache'
import { RowDataPacket } from '@/lib/types'

// ============== NOTIFICATIONS ==============

export async function getNotifications() {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return []

    try {
        const notifications = await query<RowDataPacket[]>(`
            SELECT * FROM notifications 
            WHERE userId = ?
            ORDER BY createdAt DESC
            LIMIT 20
        `, [session.userId])
        return notifications
    } catch (error) {
        console.error('Get notifications error:', error)
        return []
    }
}

export async function getUnreadCount() {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return 0

    try {
        const result = await query<RowDataPacket[]>(`
            SELECT COUNT(*) as count FROM notifications 
            WHERE userId = ? AND isRead = FALSE
        `, [session.userId])
        return result[0]?.count || 0
    } catch (error) {
        console.error('Get unread count error:', error)
        return 0
    }
}

export async function markAsRead(notificationId: string) {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return { error: 'Not authenticated' }

    try {
        await query(
            'UPDATE notifications SET isRead = TRUE WHERE id = ? AND userId = ?',
            [notificationId, session.userId]
        )
        return { success: true }
    } catch (error) {
        console.error('Mark as read error:', error)
        return { error: 'Failed to mark as read' }
    }
}

export async function markAllAsRead() {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn) return { error: 'Not authenticated' }

    try {
        await query(
            'UPDATE notifications SET isRead = TRUE WHERE userId = ?',
            [session.userId]
        )
        return { success: true }
    } catch (error) {
        console.error('Mark all as read error:', error)
        return { error: 'Failed to mark all as read' }
    }
}

// ============== AUDIT LOGGING ==============
// Audit rows are written by the actions themselves on the server. There is
// deliberately no exported action that writes arbitrary audit entries.

export async function getAuditLogs(limit: number = 50, offset: number = 0) {
    const session = await getVerifiedSession()
    if (!session.isLoggedIn || session.role !== 'ADMIN') {
        return []
    }

    try {
        const logs = await query<RowDataPacket[]>(`
            SELECT 
                al.*,
                u.militaryId,
                COALESCE(sp.fullName, u.email) as userName
            FROM audit_logs al
            LEFT JOIN users u ON al.userId = u.id
            LEFT JOIN student_profiles sp ON u.id = sp.userId
            ORDER BY al.createdAt DESC
            LIMIT ? OFFSET ?
        `, [Math.min(Math.max(Math.trunc(Number(limit)) || 50, 1), 500), Math.max(Math.trunc(Number(offset)) || 0, 0)])
        return logs
    } catch (error) {
        console.error('Get audit logs error:', error)
        return []
    }
}
