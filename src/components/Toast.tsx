'use client'

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useT } from '@/i18n/client'
import styles from './Toast.module.css'

type ToastType = 'success' | 'error' | 'info' | 'warning'

interface Toast {
    id: string
    message: string
    type: ToastType
}

interface ToastContextType {
    showToast: (message: string, type?: ToastType) => void
}

const ToastContext = createContext<ToastContextType | undefined>(undefined)
const TOAST_EVENT = 'afaq:toast'

// Errors stay longer than confirmations so they can be read (WCAG 2.2.1).
const DURATION: Record<ToastType, number> = { success: 4000, info: 5000, warning: 7000, error: 8000 }

export function useToast() {
    const context = useContext(ToastContext)
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider')
    }
    return context
}

// Non-blocking replacement for window.alert(), usable from any client code
// (event handlers, helpers) without a hook. The ToastProvider shows it.
function emit(message: string, type: ToastType) {
    if (typeof window === 'undefined' || !message) return
    window.dispatchEvent(new CustomEvent<Omit<Toast, 'id'>>(TOAST_EVENT, { detail: { message, type } }))
}

export const notify = {
    success: (message: string) => emit(message, 'success'),
    error: (message: string) => emit(message, 'error'),
    info: (message: string) => emit(message, 'info'),
    warning: (message: string) => emit(message, 'warning'),
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
    const t = useT()
    const [paused, setPaused] = useState(false)
    const remaining = useRef(DURATION[toast.type])
    const startedAt = useRef(0)

    useEffect(() => {
        if (paused) return
        startedAt.current = Date.now()
        const timer = setTimeout(() => onDismiss(toast.id), remaining.current)
        return () => {
            clearTimeout(timer)
            remaining.current -= Date.now() - startedAt.current
        }
    }, [paused, toast.id, onDismiss])

    const icon = {
        success: 'fa-check-circle',
        error: 'fa-times-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle',
    }[toast.type]

    return (
        <div
            className={`${styles.toast} ${styles[toast.type]}`}
            role={toast.type === 'error' ? 'alert' : 'status'}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
        >
            <div className={styles.icon} aria-hidden="true">
                <i className={`fa ${icon}`}></i>
            </div>
            <span className={styles.message}>{toast.message}</span>
            <button
                type="button"
                className={styles.closeBtn}
                onClick={() => onDismiss(toast.id)}
                aria-label={t('Close')}
            >
                <i className="fa fa-times" aria-hidden="true"></i>
            </button>
        </div>
    )
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([])

    const dismissToast = useCallback((id: string) => {
        setToasts(prev => prev.filter(t => t.id !== id))
    }, [])

    const showToast = useCallback((message: string, type: ToastType = 'info') => {
        const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `${Date.now()}_${Math.random().toString(36).slice(2)}`
        // At most 4 on screen; the oldest goes first.
        setToasts(prev => [...prev.slice(-3), { id, message, type }])
    }, [])

    useEffect(() => {
        const onToast = (event: Event) => {
            const { message, type } = (event as CustomEvent<Omit<Toast, 'id'>>).detail
            showToast(message, type)
        }
        window.addEventListener(TOAST_EVENT, onToast)
        return () => window.removeEventListener(TOAST_EVENT, onToast)
    }, [showToast])

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <div className={styles.toastContainer} aria-live="polite" aria-relevant="additions">
                {toasts.map(toast => (
                    <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
                ))}
            </div>
        </ToastContext.Provider>
    )
}
