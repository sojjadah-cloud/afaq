import type { MetadataRoute } from 'next'

// The portal is a members-only intranet: nothing behind the login should be
// indexed, and crawlers get an explicit answer instead of a redirect to /login.
export default function robots(): MetadataRoute.Robots {
    return { rules: { userAgent: '*', disallow: '/' } }
}
