import type { Metadata } from 'next';
import Link from 'next/link';
import { getProperty } from '@/lib/property';

/**
 * Replaces Next.js's bare default 404, which had no main landmark, kept the home
 * page's title and gave guests no way back to the site.
 */
export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return { title: `Page not found | ${property.name}` };
}

export default async function NotFound() {
    const property = await getProperty();
    return (
        <main className="min-h-screen bg-slate-50 flex items-center justify-center px-6">
            <div className="text-center max-w-md">
                <p className="text-sm font-semibold uppercase tracking-widest text-brand-gold-dark">404</p>
                <h1 className="mt-2 font-serif text-3xl font-bold text-slate-900">Page not found</h1>
                <p className="mt-3 text-slate-600">That page doesn&apos;t exist or has moved.</p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <Link href="/" className="inline-flex items-center px-6 py-3 bg-brand-gold hover:bg-yellow-500 text-slate-900 font-semibold rounded-full transition-colors">
                        Back to {property.name}
                    </Link>
                    <Link href="/rooms" className="inline-flex items-center px-6 py-3 border border-slate-300 text-slate-800 font-semibold rounded-full hover:bg-white transition-colors">
                        See the rooms
                    </Link>
                </div>
            </div>
        </main>
    );
}
