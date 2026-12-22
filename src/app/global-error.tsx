'use client'

// Last-resort error page for failures in the root layout itself (when the
// normal error page, header and translations cannot render). It must provide
// its own <html> and <body>, so it is plain and bilingual.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    return (
        <html lang="en">
            <body style={{ fontFamily: 'system-ui, sans-serif', display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', margin: 0, background: '#fbfaf4', color: '#333' }}>
                <main style={{ maxWidth: 480, padding: '2rem', textAlign: 'center' }}>
                    <h1 style={{ fontSize: '1.5rem' }}>Something went wrong</h1>
                    <p lang="ar" dir="rtl">حدث خطأ ما</p>
                    <p>Please try again. If the problem continues, contact the club administrator.</p>
                    {error.digest && <p style={{ color: '#717171', fontSize: '0.85rem' }}>Reference: {error.digest}</p>}
                    <button
                        type="button"
                        onClick={reset}
                        style={{ background: '#7a6a1f', color: '#fff', border: 0, borderRadius: 8, padding: '0.7rem 1.2rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                        Try again / حاول مرة أخرى
                    </button>
                </main>
            </body>
        </html>
    )
}
