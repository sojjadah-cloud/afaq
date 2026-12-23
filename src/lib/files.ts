import { randomBytes } from 'crypto'
import { query } from './db'

// Uploaded files live in the SQLite database so they work on hosts without a
// persistent or public filesystem; they are served by /api/files/[id].

export const MAX_UPLOAD_MB = 25
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
const DAILY_UPLOAD_COUNT = 40
const DAILY_UPLOAD_BYTES = 250 * 1024 * 1024

export const FORM_EXTENSIONS = ['pdf', 'doc', 'docx']
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp']
export const ATTACHMENT_EXTENSIONS = [...FORM_EXTENSIONS, 'ppt', 'pptx', 'xls', 'xlsx', 'zip', ...IMAGE_EXTENSIONS]

const MIME: Record<string, string> = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    zip: 'application/zip',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
}

// Leading bytes each format must start with, so a renamed file can't pass as another type.
const OLE = [0xd0, 0xcf, 0x11, 0xe0]
const ZIP = [0x50, 0x4b]
const SIGNATURES: Record<string, number[][]> = {
    pdf: [[0x25, 0x50, 0x44, 0x46]],
    doc: [OLE], ppt: [OLE], xls: [OLE],
    docx: [ZIP], pptx: [ZIP], xlsx: [ZIP], zip: [ZIP],
    png: [[0x89, 0x50, 0x4e, 0x47]],
    jpg: [[0xff, 0xd8, 0xff]], jpeg: [[0xff, 0xd8, 0xff]],
    gif: [[0x47, 0x49, 0x46, 0x38]],
    webp: [[0x52, 0x49, 0x46, 0x46]],
}

function extensionOf(name: string) {
    return (name.split('.').pop() || '').toLowerCase()
}

function cleanName(name: string) {
    const base = name.split(/[\\/]/).pop() || 'file'
    return base.replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 150) || 'file'
}

export type SavedFile = { id: string; url: string; name: string; isImage: boolean }

export async function saveUpload(
    file: File | null,
    opts: { allowed: string[]; userId?: string; label?: string }
): Promise<SavedFile | { error: string }> {
    const label = opts.label || 'File'
    if (!file || typeof file === 'string' || file.size === 0) {
        return { error: `${label} is required` }
    }
    if (file.size > MAX_UPLOAD_BYTES) {
        return { error: `${label} is too large. Maximum size is ${MAX_UPLOAD_MB} MB.` }
    }

    const ext = extensionOf(file.name)
    if (!opts.allowed.includes(ext)) {
        return { error: `${label} must be one of: ${opts.allowed.map(e => '.' + e).join(', ')}` }
    }

    const data = Buffer.from(await file.arrayBuffer())
    const matches = (SIGNATURES[ext] || []).some(sig => sig.every((b, i) => data[i] === b))
    if (!matches) {
        return { error: `${label} does not look like a valid .${ext} file` }
    }

    // A WebP file is a RIFF container with "WEBP" at offset 8; RIFF alone also matches WAV/AVI.
    if (ext === 'webp' && data.subarray(8, 12).toString('latin1') !== 'WEBP') {
        return { error: `${label} does not look like a valid .${ext} file` }
    }

    // Per-user upload budget, so one account cannot fill the database volume.
    if (opts.userId) {
        const usage = await query<{ n: number; bytes: number }[]>(
            "SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes FROM files WHERE uploadedById = ? AND createdAt >= datetime(NOW(), '-1 day')",
            [opts.userId]
        )
        if (Number(usage[0]?.n) >= DAILY_UPLOAD_COUNT || Number(usage[0]?.bytes) + data.length > DAILY_UPLOAD_BYTES) {
            return { error: 'You have reached the daily upload limit. Please try again tomorrow.' }
        }
    }

    const id = `file_${randomBytes(12).toString('hex')}`
    const name = cleanName(file.name)
    await query(
        'INSERT INTO files (id, name, mimeType, size, data, uploadedById, createdAt) VALUES (?, ?, ?, ?, ?, ?, NOW())',
        [id, name, MIME[ext], data.length, data, opts.userId || null]
    )
    return { id, url: `/api/files/${id}`, name, isImage: IMAGE_EXTENSIONS.includes(ext) }
}

// Application forms carry the applicant's personal details, so they are not
// shown to every member like other project attachments. Older seed rows are named
// "Project Application Form.docx", new ones "Application Form - <file>".
export const APPLICATION_FORM_SQL = "name LIKE '%Application Form%'"
export function isApplicationForm(name: unknown): boolean {
    return /application form/i.test(String(name ?? ''))
}

// Who may download a stored file. Images and ordinary attachments stay readable by
// any signed-in member (they appear on shared pages); an application form only by
// the uploader, the project owner, its approved members, and staff/admins.
export async function canReadFile(fileId: string, user: { id: string; role: string }): Promise<boolean> {
    if (user.role === 'ADMIN' || user.role === 'STAFF') return true
    const forms = await query<{ projectId: string; createdById: string; uploadedById: string | null }[]>(
        `SELECT pa.projectId, p.createdById, f.uploadedById
         FROM project_attachments pa
         JOIN projects p ON p.id = pa.projectId
         LEFT JOIN files f ON f.id = ?
         WHERE pa.url = ? AND pa.${APPLICATION_FORM_SQL}`,
        [fileId, `/api/files/${fileId}`]
    )
    if (forms.length === 0) return true
    for (const form of forms) {
        if (form.createdById === user.id || form.uploadedById === user.id) return true
        const member = await query<unknown[]>(
            `SELECT 1 FROM project_members WHERE projectId = ? AND userId = ? AND status = 'APPROVED'`,
            [form.projectId, user.id]
        )
        if (member.length > 0) return true
    }
    return false
}
