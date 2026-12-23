'use client'

import { useState } from 'react'
import { useT } from '@/i18n/client'

// Renders long admin lists in steps instead of all at once. Filtering still runs on
// the full list; whenever the filtered list changes, the view starts again from
// the first step.
export function useShowMore<T>(items: T[], step = 50) {
    const t = useT()
    const [state, setState] = useState({ items, limit: step })
    const limit = state.items === items ? state.limit : step
    const shown = items.length > limit ? items.slice(0, limit) : items
    const remaining = items.length - shown.length

    const more = remaining > 0 ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', padding: '1rem 0 0', flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--muted)', fontSize: '0.9rem' }} aria-live="polite">
                {t('Showing {shown} of {total}', { shown: shown.length, total: items.length })}
            </span>
            <button
                type="button"
                onClick={() => setState({ items, limit: limit + step })}
                style={{
                    minHeight: 44, padding: '0.5rem 1.25rem', borderRadius: 999,
                    border: '1px solid var(--gold-text)', background: 'white',
                    color: 'var(--gold-text)', fontWeight: 600, cursor: 'pointer',
                }}
            >
                {t('Show {n} more', { n: Math.min(step, remaining) })}
            </button>
        </div>
    ) : null

    return { shown, more }
}
