'use client'

import { useEffect } from 'react'

const DIALOG = '[role="dialog"][aria-modal="true"]'
const FOCUSABLE = [
    'a[href]', 'area[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])', 'textarea:not([disabled])', 'iframe', '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
].join(',')

function openDialogs(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>(DIALOG)).filter(d => d.offsetParent !== null || d.getClientRects().length > 0)
}

function focusables(dialog: HTMLElement): HTMLElement[] {
    return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.getClientRects().length > 0)
}

// Gives every modal in the app (role="dialog" + aria-modal="true") the behaviour
// a modal needs, in one place instead of in each of the ~16 dialogs:
// - focus moves into the dialog when it opens and back to the trigger when it closes
// - Tab / Shift+Tab stay inside the topmost dialog
// - Escape closes it (by clicking its backdrop, which every closable dialog already handles)
// - the page behind does not scroll while a dialog is open
// - a text selection that starts inside the dialog and ends on the backdrop no
//   longer closes it (that used to throw away half-filled forms)
export default function DialogManager() {
    useEffect(() => {
        const returnFocus = new Map<HTMLElement, HTMLElement | null>()
        let pointerDownInside = false
        let savedOverflow: string | null = null

        const sync = () => {
            const dialogs = openDialogs()

            // Newly opened dialogs: remember the trigger, move focus inside.
            for (const dialog of dialogs) {
                if (returnFocus.has(dialog)) continue
                returnFocus.set(dialog, document.activeElement as HTMLElement | null)
                if (!dialog.contains(document.activeElement)) {
                    const target = dialog.querySelector<HTMLElement>('[autofocus]') || focusables(dialog)[0]
                    if (target) target.focus()
                    else {
                        if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1')
                        dialog.focus()
                    }
                }
            }

            // Closed dialogs: give focus back to whatever opened them.
            for (const [dialog, trigger] of returnFocus) {
                if (dialogs.includes(dialog) && dialog.isConnected) continue
                returnFocus.delete(dialog)
                if (trigger && trigger.isConnected && (!document.activeElement || document.activeElement === document.body)) {
                    trigger.focus()
                }
            }

            if (dialogs.length && savedOverflow === null) {
                savedOverflow = document.body.style.overflow
                document.body.style.overflow = 'hidden'
            } else if (!dialogs.length && savedOverflow !== null) {
                document.body.style.overflow = savedOverflow
                savedOverflow = null
            }
        }

        const onKeyDown = (event: KeyboardEvent) => {
            const dialogs = openDialogs()
            const top = dialogs[dialogs.length - 1]
            if (!top) return

            if (event.key === 'Escape') {
                const backdrop = top.parentElement
                if (backdrop && backdrop !== document.body) {
                    event.preventDefault()
                    pointerDownInside = false
                    backdrop.click()
                }
                return
            }

            if (event.key === 'Tab') {
                const items = focusables(top)
                if (!items.length) {
                    event.preventDefault()
                    return
                }
                const first = items[0]
                const last = items[items.length - 1]
                const active = document.activeElement as HTMLElement | null
                if (event.shiftKey && (active === first || !top.contains(active))) {
                    event.preventDefault()
                    last.focus()
                } else if (!event.shiftKey && (active === last || !top.contains(active))) {
                    event.preventDefault()
                    first.focus()
                }
            }
        }

        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Element | null
            pointerDownInside = !!target?.closest(DIALOG)
        }

        // Runs before React's own click handling (window capture phase).
        const onClick = (event: MouseEvent) => {
            const target = event.target as Element | null
            if (!pointerDownInside || !target || target.closest(DIALOG)) return
            const isBackdrop = Array.from(target.children).some(child => child.matches(DIALOG))
            if (isBackdrop) {
                event.stopPropagation()
                event.preventDefault()
            }
            pointerDownInside = false
        }

        const observer = new MutationObserver(sync)
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['role', 'aria-modal', 'style', 'class'] })
        document.addEventListener('keydown', onKeyDown)
        window.addEventListener('pointerdown', onPointerDown, true)
        window.addEventListener('click', onClick, true)
        sync()

        return () => {
            observer.disconnect()
            document.removeEventListener('keydown', onKeyDown)
            window.removeEventListener('pointerdown', onPointerDown, true)
            window.removeEventListener('click', onClick, true)
            if (savedOverflow !== null) document.body.style.overflow = savedOverflow
        }
    }, [])

    return null
}
