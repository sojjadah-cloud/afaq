// Only allow returning to a path on this site after login. Browsers treat "\" like
// "/", so "/\evil.example" would leave the site; control characters are rejected too.
// Kept free of framework imports so it can be unit-tested directly (tests/redirect.test.ts).
export function safeNext(next: string | null): string | null {
    if (!next || next.length > 500 || !next.startsWith('/') || next.startsWith('//')) return null
    if (/[\\\u0000-\u001f\u007f]/.test(next)) return null
    try {
        const base = 'http://afaq.local'
        const url = new URL(next, base)
        if (url.origin !== base || url.pathname.startsWith('/login')) return null
        return url.pathname + url.search + url.hash
    } catch {
        return null
    }
}
