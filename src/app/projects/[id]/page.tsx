import { query } from '@/lib/db'
import { getSession } from '@/lib/auth'
import styles from './page.module.css'
import Link from 'next/link'
import { RowDataPacket } from '@/lib/types'
import { notFound } from 'next/navigation'
import ProjectActions from './ProjectActions'
import ProjectActivity, { ActivityItem, SupervisorPicker } from './ProjectActivity'
import { MarkdownRenderer } from '@/components/MarkdownRenderer'
import { initials } from '@/lib/utils'
import { CLUB_SLUG } from '@/lib/sections'
import { STAGES, StageKey, STATUS_LABELS } from '../stages'
import { getT } from '@/i18n/server'
import { formatDay } from '@/i18n/core'
import { localize, localizeRow } from '@/lib/localized'
import { recordTitle } from '@/lib/metadata'
import { isApplicationForm } from '@/lib/files'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    return recordTitle('SELECT title, titleAr FROM projects WHERE id = ?', id, 'Project')
}

export const dynamic = 'force-dynamic'

function fileIcon(name: string) {
    const ext = (String(name).split('.').pop() || '').toLowerCase()
    if (ext === 'pdf') return 'fa-file-pdf'
    if (ext === 'doc' || ext === 'docx') return 'fa-file-word'
    if (ext === 'ppt' || ext === 'pptx') return 'fa-file-powerpoint'
    if (ext === 'xls' || ext === 'xlsx') return 'fa-file-excel'
    if (ext === 'zip') return 'fa-file-zipper'
    return 'fa-file'
}

interface Project extends RowDataPacket {
    id: string
    title: string
    description: string
    status: string
    category: string
    progress: number
    createdById: string
    createdAt: Date
    updatedAt: Date
    creatorName: string
}

interface Member extends RowDataPacket {
    userId: string
    fullName: string
    militaryId: string
    role: string
    status: string
}

export default async function ProjectDetails({
    params
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const session = await getSession()
    const { t, lang } = await getT()

    // Fetch Project Details with Creator Name
    const projects = await query<Project[]>(
        `SELECT p.*, u.militaryId, sp.fullName as creatorName, sp.fullNameAr as creatorNameAr, d.name as departmentName, d.code as departmentCode
       FROM projects p
       LEFT JOIN users u ON p.createdById = u.id
       LEFT JOIN student_profiles sp ON u.id = sp.userId
       LEFT JOIN departments d ON d.id = p.departmentId
       WHERE p.id = ?`,
        [id]
    )

    // The raw row feeds the edit form (both languages); the page shows the visitor's language.
    const rawProject = projects[0]
    if (!rawProject) {
        notFound()
    }
    const project = localizeRow(rawProject, lang)

    // Fetch Project Members
    const members = localize(await query<Member[]>(
        `SELECT pm.userId, pm.role, pm.status, sp.fullName, sp.fullNameAr, u.militaryId 
       FROM project_members pm
       JOIN users u ON pm.userId = u.id
       LEFT JOIN student_profiles sp ON u.id = sp.userId
       WHERE pm.projectId = ?`,
        [id]
    ), lang)

    // Fetch Attachments
    const attachments = await query<RowDataPacket[]>(
        'SELECT * FROM project_attachments WHERE projectId = ? ORDER BY uploadedAt DESC',
        [id]
    )

    // Check membership status
    let isMember = false
    let memberStatus
    const membership = members.find(m => m.userId === session.userId)
    if (membership) {
        isMember = true
        memberStatus = membership.status
    }

    const isOwner = project.createdById === session.userId

    // Fetch pending members if owner
    let pendingMembers: any[] = []
    if (isOwner) {
        pendingMembers = localize(await query<RowDataPacket[]>(
            `SELECT pm.userId, sp.fullName, sp.fullNameAr, u.militaryId 
             FROM project_members pm
             JOIN users u ON pm.userId = u.id
             LEFT JOIN student_profiles sp ON u.id = sp.userId
             WHERE pm.projectId = ? AND pm.status = 'PENDING'`,
            [id]
        ), lang)
    }

    const activityRows = localize(await query<RowDataPacket[]>(
        `SELECT pu.id, pu.type, pu.message, pu.messageAr, pu.progress, pu.createdAt, u.role as authorRole,
                COALESCE(sp.fullName, u.militaryId, 'Former member') as authorName, sp.fullNameAr as authorNameAr
         FROM project_updates pu
         LEFT JOIN users u ON u.id = pu.userId
         LEFT JOIN student_profiles sp ON sp.userId = pu.userId
         WHERE pu.projectId = ?
         ORDER BY pu.createdAt DESC`,
        [id]
    ), lang)
    const activity: ActivityItem[] = activityRows.map(r => ({
        id: r.id, type: r.type, message: r.message, progress: r.progress === null ? null : Number(r.progress),
        createdAt: String(r.createdAt), authorName: r.authorName, authorRole: r.authorRole || '',
    }))

    const isStaff = session.role === 'ADMIN' || session.role === 'STAFF'
    const isApprovedMember = isOwner || members.some(m => m.userId === session.userId && m.status === 'APPROVED')
    // The application form holds the applicant's personal details: team and staff only
    // (the file route enforces the same rule).
    const visibleAttachments = isApprovedMember || isStaff ? attachments : attachments.filter(att => !isApplicationForm(att.name))
    const supervisorRows = project.supervisorId
        ? await query<RowDataPacket[]>(
            'SELECT COALESCE(sp.fullName, u.militaryId) as name, sp.fullNameAr as nameAr FROM users u LEFT JOIN student_profiles sp ON sp.userId = u.id WHERE u.id = ?',
            [project.supervisorId]
        ).then(rows => localize(rows, lang))
        : []
    const supervisorName = supervisorRows[0]?.name || ''
    const staffOptions = isStaff
        ? await query<RowDataPacket[]>(
            `SELECT u.id, COALESCE(sp.fullName, u.militaryId) as name, sp.fullNameAr as nameAr FROM users u
             LEFT JOIN student_profiles sp ON sp.userId = u.id
             WHERE u.role IN ('STAFF', 'ADMIN') AND u.isActive = 1 ORDER BY name`
        ).then(rows => localize(rows, lang))
        : []

    // Approved members for ownership transfer
    const approvedMembers = members.filter(m => m.status === 'APPROVED')

    const sectionName = project.departmentName ? String(project.departmentName).replace(/ Department$/, '') : 'Scientific Club'
    const sectionSlug = project.departmentCode ? String(project.departmentCode).toLowerCase() : CLUB_SLUG
    const stage = (Object.keys(STAGES) as StageKey[]).find(k => (STAGES[k].statuses as readonly string[]).includes(project.status))
    const backHref = stage ? `/projects/${stage}/${sectionSlug}` : '/projects'

    return (
        <main className={styles.main}>
            <div className={styles.header}>
                <Link href={backHref} className={styles.backLink}>
                    <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> {stage ? t('Back to {name}', { name: t(sectionName) }) : t('Back to Projects')}
                </Link>
                <div className={styles.titleSection}>
                    <h1>{project.title}</h1>
                    <span className={`${styles.status} ${styles[project.status.toLowerCase()]}`}>
                        {t(STATUS_LABELS[project.status] || project.status)}
                    </span>
                </div>
                <div className={styles.meta}>
                    <span className={styles.metaItem}>
                        <i className="fa-solid fa-building-columns" aria-hidden="true"></i> {t(sectionName)}
                    </span>
                    <span className={styles.metaItem}>
                        <i className="fa-solid fa-tag" aria-hidden="true"></i> {t(project.category)}
                    </span>
                    <span className={styles.metaItem}>
                        <i className="fa-solid fa-calendar" aria-hidden="true"></i> {formatDay(lang, project.createdAt)}
                    </span>
                    <span className={styles.metaItem}>
                        <i className="fa-solid fa-user" aria-hidden="true"></i> {project.creatorName || project.militaryId}
                    </span>
                </div>
            </div>

            <div className={styles.grid}>
                <div className={styles.content}>
                    <section className={styles.section}>
                        <h2>{t('Description')}</h2>
                        <div className={`${styles.description} markdown-content`}>
                            <MarkdownRenderer content={project.description} />
                        </div>
                    </section>

                    <section className={styles.section}>
                        <h2>{t('Progress')}</h2>
                        <div className={styles.progressContainer}>
                            <div className={styles.progressBar}>
                                <div
                                    className={styles.progressFill}
                                    style={{ width: `${project.progress}%` }}
                                ></div>
                            </div>
                            <span className={styles.progressText}>{t('{n}% complete', { n: project.progress })}</span>
                        </div>
                    </section>

                    {visibleAttachments.length > 0 && (
                        <section className={styles.section}>
                            <h2>{t('Attachments')}</h2>
                            <div className={styles.attachmentList}>
                                {visibleAttachments.map(att => (
                                    <div key={att.id} className={styles.attachmentItem}>
                                        {att.type === 'IMAGE' ? (
                                            <div className={styles.imageWrapper}>
                                                <img
                                                    src={att.url}
                                                    alt={att.name}
                                                    className={styles.projectImage}
                                                />
                                                <span className={styles.imageCaption}>{att.name}</span>
                                            </div>
                                        ) : (
                                            <a href={att.url} download={att.name} className={styles.fileLink}>
                                                <i className={`fa-solid ${fileIcon(att.name)}`} aria-hidden="true"></i>
                                                <span>{att.name}</span>
                                                <i className="fa-solid fa-download" style={{ marginInlineStart: 'auto' }} aria-hidden="true"></i>
                                            </a>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    <ProjectActivity
                        projectId={id}
                        items={activity}
                        canPostUpdate={isApprovedMember}
                        canPostFeedback={!isApprovedMember && isStaff}
                        currentProgress={Number(project.progress) || 0}
                        isCompleted={project.status === 'COMPLETED'}
                    />
                </div>

                <aside className={styles.sidebar}>
                    <div className={styles.card}>
                        <h3>{t('Supervisor')}</h3>
                        {supervisorName ? (
                            <div className={styles.member}>
                                <div className={styles.memberAvatar}>{initials(supervisorName)}</div>
                                <div className={styles.memberInfo}>
                                    <span className={styles.memberName}>{supervisorName}</span>
                                    <span className={styles.memberRole}>{t('Supervisor')}</span>
                                </div>
                            </div>
                        ) : (
                            <p className={styles.empty}>{t('No supervisor assigned yet.')}</p>
                        )}
                        {isStaff && (
                            <SupervisorPicker
                                projectId={id}
                                current={project.supervisorId || ''}
                                staff={staffOptions.map(s => ({ id: String(s.id), name: String(s.name) }))}
                            />
                        )}
                    </div>

                    <div className={styles.card}>
                        <h3>{t('Team Members')}</h3>
                        <div className={styles.memberList}>
                            {members.filter(m => m.status === 'APPROVED' || m.role === 'Owner').length === 0 ? (
                                <p className={styles.empty}>{t('No active members.')}</p>
                            ) : (
                                members.filter(m => m.status === 'APPROVED' || m.role === 'Owner' || m.status === undefined).map(member => (
                                    <div key={member.userId} className={styles.member}>
                                        <div className={styles.memberAvatar}>
                                            {initials(member.fullName || member.militaryId)}
                                        </div>
                                        <div className={styles.memberInfo}>
                                            <span className={styles.memberName}>
                                                {member.fullName || member.militaryId}
                                            </span>
                                            <span className={styles.memberRole}>{t(member.role)}</span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {session.isLoggedIn && (
                        <div className={styles.card}>
                            <h3>{t('Actions')}</h3>
                            <ProjectActions
                                projectId={id}
                                isOwner={isOwner}
                                isMember={isMember}
                                memberStatus={memberStatus}
                                pendingMembers={pendingMembers}
                                initialTitle={rawProject.title}
                                initialDescription={rawProject.description}
                                initialTitleAr={rawProject.titleAr || ''}
                                initialDescriptionAr={rawProject.descriptionAr || ''}
                                projectStatus={project.status}
                                approvedMembers={approvedMembers}
                                isAdmin={session.role === 'ADMIN'}
                            />
                        </div>
                    )}
                </aside>
            </div>
        </main>
    )
}
