import { getAuditLogs } from '@/actions/notifications'
import styles from '../admin.module.css'
import Link from 'next/link'
import AdminNav from '@/components/AdminNav'
import { getSession } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { pageTitle } from '@/lib/metadata'
import { getT } from '@/i18n/server'
import { localeOf } from '@/i18n/core'

export const generateMetadata = () => pageTitle('Audit Log')

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
    const session = await getSession()
    if (session.role !== 'ADMIN') redirect('/staff')
    const { t, lang } = await getT()

    const page = Math.max(1, Math.trunc(Number((await searchParams).page)) || 1)
    // One extra row tells us whether an older page exists without a COUNT query.
    const rows = await getAuditLogs(PAGE_SIZE + 1, (page - 1) * PAGE_SIZE)
    const hasOlder = rows.length > PAGE_SIZE
    const logs = rows.slice(0, PAGE_SIZE)

    const formatDate = (date: string) => {
        return new Date(String(date).replace(' ', 'T')).toLocaleString(localeOf(lang), {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    const getActionColor = (action: string) => {
        if (action.includes('CREATE') || action.includes('ADD')) return '#10b981'
        if (action.includes('DELETE') || action.includes('REMOVE')) return '#ef4444'
        if (action.includes('UPDATE') || action.includes('EDIT')) return '#3b82f6'
        if (action.includes('LOGIN')) return '#8b5cf6'
        return '#64748b'
    }

    return (
        <main className={styles.main}>
            <div className={styles.header}>
                <h1>{t('Audit Log')}</h1>
                <p>{t('System activity and change history')}</p>
            </div>

            <AdminNav />

            <div className={styles.section}>
                <h3>{t('Recent activity')}</h3>
                <div className={styles.tableContainer}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th>{t('Time')}</th>
                                <th>{t('User')}</th>
                                <th>{t('Action')}</th>
                                <th>{t('Table')}</th>
                                <th>{t('Record ID')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.length === 0 ? (
                                <tr>
                                    <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                                        <i className="fa fa-clipboard-list" style={{ fontSize: '2rem', marginBottom: '0.5rem', display: 'block' }} aria-hidden="true"></i>
                                        {t('No audit logs recorded yet.')}
                                    </td>
                                </tr>
                            ) : (
                                logs.map((log: any) => (
                                    <tr key={log.id}>
                                        <td>{formatDate(log.createdAt)}</td>
                                        <td>
                                            {log.userName || t('System')}
                                            {log.militaryId && (
                                                <br />
                                            )}
                                            <small style={{ color: '#94a3b8' }}>{log.militaryId}</small>
                                        </td>
                                        <td>
                                            <span style={{
                                                background: `${getActionColor(log.action)}15`,
                                                color: getActionColor(log.action),
                                                padding: '0.25rem 0.75rem',
                                                borderRadius: '20px',
                                                fontSize: '0.8rem',
                                                fontWeight: 600
                                            }}>
                                                {log.action}
                                            </span>
                                        </td>
                                        <td style={{ color: '#64748b' }}>{log.tableName || '-'}</td>
                                        <td style={{ fontFamily: 'monospace', fontSize: '0.85rem' }} dir="ltr">
                                            {log.recordId ? log.recordId.substring(0, 20) + '...' : '-'}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                {(page > 1 || hasOlder) && (
                    <nav className={styles.pager} aria-label={t('Audit log pages')}>
                        {page > 1 ? (
                            <Link href={page === 2 ? '/admin/audit' : `/admin/audit?page=${page - 1}`} className={styles.pagerLink} rel="prev">
                                <i className="fa fa-arrow-left" aria-hidden="true"></i> {t('Newer')}
                            </Link>
                        ) : <span />}
                        <span className={styles.pagerInfo}>{t('Page {n}', { n: page })}</span>
                        {hasOlder ? (
                            <Link href={`/admin/audit?page=${page + 1}`} className={styles.pagerLink} rel="next">
                                {t('Older')} <i className="fa fa-arrow-right" aria-hidden="true"></i>
                            </Link>
                        ) : <span />}
                    </nav>
                )}
            </div>
        </main>
    )
}
