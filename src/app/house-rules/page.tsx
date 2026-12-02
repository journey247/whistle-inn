import type { Metadata } from 'next';
import Link from 'next/link';
import { Home } from 'lucide-react';
import { getProperty } from '@/lib/property';
import { houseRulesBlocks } from '@/lib/house-rules';

export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return {
        title: `House rules | ${property.name}`,
        description: `Check-in, check-out and house rules for ${property.name}.`,
        alternates: { canonical: '/house-rules' },
    };
}

/** "16:00" → "4:00 pm" */
function formatTime(hhmm: string): string {
    const [h, m] = hhmm.split(':').map(Number);
    const hour = h % 12 || 12;
    return `${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export default async function HouseRulesPage() {
    const property = await getProperty();
    const blocks = houseRulesBlocks(property.houseRules);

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

            <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
                <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-serif mb-6">House rules</h1>

                <ul className="mb-8 grid gap-2 text-slate-800">
                    <li>Check-in after {formatTime(property.checkinTime)}</li>
                    <li>Check-out by {formatTime(property.checkoutTime)}</li>
                    <li>Up to {property.maxGuests} guests</li>
                </ul>

                {blocks.length === 0 ? (
                    <p className="text-slate-700">
                        House rules are being written. Questions? Call {property.hostName} at{' '}
                        <a href={`tel:${property.phoneE164}`} className="font-semibold underline">{property.phone}</a>.
                    </p>
                ) : (
                    <div className="space-y-4 text-slate-800 leading-relaxed">
                        {blocks.map((block, i) => {
                            if (block.type === 'heading') {
                                return <h2 key={i} className="text-xl font-bold text-slate-900 font-serif pt-4">{block.text}</h2>;
                            }
                            if (block.type === 'list') {
                                return (
                                    <ul key={i} className="list-disc pl-6 space-y-2">
                                        {block.items.map((item, j) => <li key={j}>{item}</li>)}
                                    </ul>
                                );
                            }
                            return <p key={i}>{block.text}</p>;
                        })}
                    </div>
                )}
            </main>
        </div>
    );
}
