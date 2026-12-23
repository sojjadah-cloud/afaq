import { getSession } from '@/lib/auth'
import { getActiveUser } from '@/lib/session'
import { query } from '@/lib/db'
import { RowDataPacket } from '@/lib/types'
import { canReadFile } from '@/lib/files'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const user = await getActiveUser(await getSession())
    if (!user) {
        return new Response('Unauthorized', { status: 401 })
    }

    const { id } = await params
    if (!(await canReadFile(id, user))) {
        // 404 rather than 403 so the response does not confirm the file exists.
        return new Response('Not found', { status: 404 })
    }
    // A file never changes after upload, so its id doubles as a strong ETag.
    const etag = `"${id}"`
    if (request.headers.get('if-none-match') === etag) {
        return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'private, max-age=31536000, immutable', Vary: 'Cookie' } })
    }
    const rows = await query<RowDataPacket[]>('SELECT name, mimeType, size, data FROM files WHERE id = ?', [id])
    const file = rows[0]
    if (!file) {
        return new Response('Not found', { status: 404 })
    }

    // Only images render inline; everything else downloads so the browser never executes it.
    const disposition = String(file.mimeType).startsWith('image/') ? 'inline' : 'attachment'
    return new Response(new Uint8Array(file.data), {
        headers: {
            'Content-Type': file.mimeType,
            'Content-Length': String(file.size),
            'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
            'Cache-Control': 'private, max-age=31536000, immutable',
            ETag: etag,
            Vary: 'Cookie',
            'X-Content-Type-Options': 'nosniff',
        },
    })
}
