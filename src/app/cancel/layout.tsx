import type { Metadata } from 'next';
import { getProperty } from '@/lib/property';

// The page is a client component, so its title lives here. Without one it showed
// the home page's title, which tells screen-reader users nothing about where they are.
export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return {
        title: `Cancel your booking | ${property.name}`,
    };
}

export default function Layout({ children }: { children: React.ReactNode }) {
    return <main>{children}</main>;
}
