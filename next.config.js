/** @type {import('next').NextConfig} */
const nextConfig = {
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'images.unsplash.com',
            },
            {
                // Photos owners upload in Property setup (Vercel Blob).
                protocol: 'https',
                hostname: '*.public.blob.vercel-storage.com',
            },
        ],
    },

    // www served a full second copy of the site, and Google listed some pages
    // under it. Guest pages go to the bare domain for good (308). Left alone:
    // /api (webhooks, calendar feeds), /admin (Nora's login and phone alerts
    // belong to the address they were set up on) and files.
    async redirects() {
        return [
            {
                source: '/:path((?!api(?:/|$)|admin(?:/|$)|_next/|.*\\.).*)',
                has: [{ type: 'host', value: 'www\\.(?<domain>.+)' }],
                destination: 'https://:domain/:path',
                permanent: true,
            },
        ];
    },

    // Security headers
    async headers() {
        return [
            {
                source: '/:path*',
                headers: [
                    {
                        key: 'X-Frame-Options',
                        value: 'DENY'
                    },
                    {
                        key: 'X-Content-Type-Options',
                        value: 'nosniff'
                    },
                    {
                        key: 'Referrer-Policy',
                        value: 'strict-origin-when-cross-origin'
                    },
                    {
                        key: 'X-XSS-Protection',
                        value: '1; mode=block'
                    },
                    {
                        key: 'Permissions-Policy',
                        value: 'camera=(), microphone=(), geolocation=()'
                    },
                    {
                        key: 'Strict-Transport-Security',
                        value: 'max-age=63072000; includeSubDomains; preload'
                    }
                ],
            },
            {
                source: '/api/:path*',
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'no-store, no-cache, must-revalidate, proxy-revalidate'
                    },
                    {
                        key: 'Pragma',
                        value: 'no-cache'
                    },
                    {
                        key: 'Expires',
                        value: '0'
                    }
                ],
            }
        ];
    },

    poweredByHeader: false,
};

module.exports = nextConfig;
