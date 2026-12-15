import type { Metadata } from 'next';
import { getProperty } from '@/lib/property';

// The page is a client component, so its title lives here. Without one it showed
// the home page's title, which tells screen-reader users nothing about where they are.
export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return {
        title: `Host dashboard | ${property.name}`,
        // Lets the owner add the dashboard to her Home Screen, which an iPhone
        // needs before it allows booking alerts.
        manifest: '/admin/manifest.webmanifest',
        appleWebApp: { capable: true, title: property.name, statusBarStyle: 'default' },
    };
}

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
