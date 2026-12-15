import { getProperty } from '@/lib/property';

/** Makes /admin installable on a phone's Home Screen, which iPhones require for alerts. */
export async function GET() {
    const property = await getProperty();
    const manifest = {
        id: '/admin',
        name: property.name,
        short_name: property.name,
        start_url: '/admin',
        scope: '/admin',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#DAA520',
        icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png' }],
    };
    return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/manifest+json' } });
}
