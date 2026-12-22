import type { IronSession } from 'iron-session'
import { query } from './db'
import { RowDataPacket } from './types'
import type { SessionData } from './auth'

export interface ActiveUser {
    id: string
    role: string
}

// A session is only valid while its user still exists, is active, and its
// sessionVersion matches. Bumping users.sessionVersion (role change, password
// change, deactivation) signs that user out everywhere.
export async function getActiveUser(session: IronSession<SessionData>): Promise<ActiveUser | null> {
    if (!session.isLoggedIn || !session.userId) return null
    const rows = await query<RowDataPacket[]>(
        'SELECT id, role, isActive, sessionVersion FROM users WHERE id = ?',
        [session.userId]
    )
    const user = rows[0]
    if (!user || !user.isActive) return null
    if ((Number(user.sessionVersion) || 0) !== (session.sessionVersion || 0)) return null
    return { id: user.id, role: user.role }
}

export interface VerifiedSession {
    isLoggedIn: boolean
    userId: string
    role: string
}

// The session as server actions should see it: the cookie is only trusted after
// getActiveUser() has confirmed the user still exists, is active, and has the same
// sessionVersion. The role always comes from the database, never from the cookie,
// so a deactivated, demoted or signed-out user loses access immediately in every
// action, not only where the route guard (src/proxy.ts) happens to run.
export async function getVerifiedSession(): Promise<VerifiedSession> {
    const { getSession } = await import('./auth')
    const user = await getActiveUser(await getSession())
    if (!user) return { isLoggedIn: false, userId: '', role: '' }
    return { isLoggedIn: true, userId: user.id, role: user.role }
}
