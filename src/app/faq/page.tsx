import type { Metadata } from 'next';
import Link from 'next/link';
import { Home } from 'lucide-react';
import { getProperty } from '@/lib/property';
import { jsonLdString } from '@/lib/request-helpers';
import { buildFaq } from '@/content/faq';

// Answers come from the property profile; refresh with admin edits.
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return {
        title: `Guest FAQ | ${property.name}, Alta CA`,
        description: `Check-in times, rooms or the whole house, pets, trains, the pool, events and cancellations at ${property.name} in Alta, CA.`,
        alternates: { canonical: '/faq' },
    };
}

export default async function FaqPage() {
    const property = await getProperty();
    const faq = buildFaq(property);

    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map(f => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
    };

    return (
        <div className="min-h-screen bg-slate-50">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
            <div className="bg-white border-b border-slate-200">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4">
                    <Link href="/" className="inline-flex items-center gap-2 text-slate-700 hover:text-slate-900 font-medium text-sm">
                        <Home className="w-4 h-4" aria-hidden="true" />
                        Back to {property.name}
                    </Link>
                </div>
            </div>

            <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
                <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-serif mb-8">Guest FAQ</h1>
                <div className="space-y-8">
                    {faq.map(f => (
                        <section key={f.q}>
                            <h2 className="text-xl font-bold text-slate-900 mb-2">{f.q}</h2>
                            <p className="text-slate-700 leading-relaxed text-lg">{f.a}</p>
                            {f.link && (
                                <Link href={f.link.href} className="inline-block mt-2 text-sm font-semibold underline text-slate-900 hover:text-brand-gold">
                                    {f.link.label}
                                </Link>
                            )}
                        </section>
                    ))}
                </div>
            </main>
        </div>
    );
}
