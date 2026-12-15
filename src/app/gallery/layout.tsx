import type { Metadata } from 'next';
import { getProperty } from '@/lib/property';

// The page is a client component, so its title lives here. Without one it showed
// the home page's title, which tells screen-reader users nothing about where they are.
export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return {
        title: `Photo gallery | ${property.name}, ${property.address.locality} ${property.address.region}`,
        description: `Photos of ${property.name} in ${property.locationLabel}: all ${property.bedrooms} bedrooms, the kitchen, the pool, the outdoor bar, the garden and the trains.`,
        // The root layout used to set every page's canonical to the home page,
        // which told search engines this page was a duplicate of it.
        alternates: { canonical: '/gallery' },
    };
}

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
