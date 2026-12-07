import type { Metadata } from 'next';
import Link from 'next/link';
import { Home } from 'lucide-react';
import { getProperty } from '@/lib/property';
import { TIERS } from '@/lib/cancellationPolicy';
import { CancellationTimeline } from '@/components/CancellationTimeline';

export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return {
        title: `Cancellation policy | ${property.name}`,
        description: `When you can cancel a stay at ${property.name} for a full or partial refund.`,
        alternates: { canonical: '/cancellation-policy' },
    };
}

export default async function CancellationPolicyPage() {
    const property = await getProperty();
    const tier = TIERS[property.cancellation.tier];

    return (
        <div className="min-h-screen bg-slate-50">
            <div className="bg-white border-b border-slate-200">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4">
                    <Link href="/" className="inline-flex items-center gap-2 text-slate-700 hover:text-slate-900 font-medium text-sm">
                        <Home className="w-4 h-4" aria-hidden="true" />
                        Back to {property.name}
                    </Link>
                </div>
            </div>

            <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 text-slate-800 leading-relaxed">
                <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-serif mb-2">Cancellation policy</h1>
                <p className="mb-8 text-slate-700">
                    These are Airbnb&rsquo;s standard {tier.label} terms, so they work the same way as when you book on Airbnb.
                </p>

                <section aria-labelledby="timeline-heading" className="p-5 bg-white border border-slate-200 rounded-xl mb-8">
                    <h2 id="timeline-heading" className="text-xl font-bold text-slate-900 font-serif mb-4">When you can cancel</h2>
                    <CancellationTimeline policy={property.cancellation} />
                </section>

                <h2 className="text-xl font-bold text-slate-900 font-serif mb-3">The details</h2>
                <ul className="list-disc pl-6 space-y-2 mb-8">
                    <li>Times are counted from check-in on your arrival date.</li>
                    <li>The cleaning fee and pool heating are refunded whenever you cancel before check-in.</li>
                    <li>Occupancy tax is refunded on every night that is refunded.</li>
                    <li>&ldquo;One night&rdquo; means the average nightly rate of your stay.</li>
                    <li>Refunds go back to the card you paid with and usually arrive within 5–10 business days.</li>
                </ul>

                <h2 className="text-xl font-bold text-slate-900 font-serif mb-3">How to cancel</h2>
                <p>
                    Use the &ldquo;Cancel booking&rdquo; link in your confirmation email. It shows your exact refund before you confirm.
                    Questions? Call {property.hostName} at{' '}
                    <a href={`tel:${property.phoneE164}`} className="font-semibold underline">{property.phone}</a>{' '}
                    or email <a href={`mailto:${property.email}`} className="font-semibold underline">{property.email}</a>.
                </p>
            </main>
        </div>
    );
}
