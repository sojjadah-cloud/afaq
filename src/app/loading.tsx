import styles from './loading.module.css'
import { getT } from '@/i18n/server'

// Shown instantly while a page renders on the server, so navigation gives
// immediate feedback instead of appearing to do nothing.
export default async function Loading() {
    const { t } = await getT()
    return (
        <div className={styles.wrap} role="status" aria-live="polite">
            <span className={styles.spinner} aria-hidden="true"></span>
            <span>{t('Loading…')}</span>
        </div>
    )
}
