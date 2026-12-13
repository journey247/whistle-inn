import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Phone } from 'lucide-react';
import { BrandHomeLink } from '@/components/BrandHomeLink';
import { getProperty } from '@/lib/property';
import { getBookingStatus } from '@/lib/checkout-settings';
import { getFromPrices } from '@/lib/from-price-server';
import { fillHouseFacts } from '@/lib/house-facts';
import { jsonLdString } from '@/lib/request-helpers';
import { RoomBookingCta } from '@/components/RoomBookingCta';
import { FromPriceLine } from '@/components/FromPriceLine';
import { AmenityList } from '@/components/AmenityList';
import { getFreeNightsSettings } from '@/lib/pricing-server';
import { FREE_NIGHTS_DETAIL, FREE_NIGHTS_HEADLINE } from '@/lib/free-nights';
import { GUIDES, getGuide } from '@/content/guides';
import { SITE_URL } from '@/config/property';

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
    return GUIDES.map(g => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    const guide = getGuide(slug);
    if (!guide) return {};
    const url = `/stay/${guide.slug}`;
    return {
        title: guide.metaTitle,
        description: guide.metaDescription,
        alternates: { canonical: url },
        openGraph: {
            type: 'website',
            title: guide.metaTitle,
            description: guide.metaDescription,
            url,
            // JPG, 1200×630: some link previews skip WebP. The page itself keeps the WebP.
            images: [{ url: `/og-stay/${guide.slug}.jpg`, width: 1200, height: 630, alt: guide.imageAlt }],
        },
    };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const copy = getGuide(slug);
    if (!copy) notFound();
    const [property, bookingStatus, fromPrices, freeNights] = await Promise.all([getProperty(), getBookingStatus(), getFromPrices(), getFreeNightsSettings()]);
    const guide = fillHouseFacts(copy, property);
    const others = GUIDES.filter(g => g.slug !== guide.slug);

    const breadcrumbs = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: property.name, item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: guide.label, item: `${SITE_URL}/stay/${guide.slug}` },
        ],
    };
    const faqJsonLd = guide.faqs?.length
        ? {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: guide.faqs.map(f => ({
                  '@type': 'Question',
                  name: f.q,
                  acceptedAnswer: { '@type': 'Answer', text: f.a },
              })),
          }
        : null;

    return (
        <main className="min-h-screen bg-slate-50">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }} />
            {faqJsonLd && (
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(faqJsonLd) }} />
            )}

            <section className="relative h-[40vh] min-h-[300px] md:h-[50vh]">
                <Image src={guide.image} alt={guide.imageAlt} fill priority sizes="100vw" quality={80} className="object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/25" />
                <nav aria-label="Breadcrumb" className="absolute top-0 inset-x-0 p-4 sm:p-6 text-sm">
                    <BrandHomeLink property={property} tone="light" className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" />
                </nav>
                <div className="absolute bottom-0 inset-x-0 p-6 sm:p-10">
                    <div className="max-w-3xl mx-auto">
                        <h1 className="font-serif text-3xl sm:text-5xl font-bold text-white drop-shadow-lg">{guide.heading}</h1>
                    </div>
                </div>
            </section>

            <article className="max-w-3xl mx-auto px-6 py-12 sm:py-16">
                <p className="text-slate-700 leading-relaxed text-lg">{guide.intro}</p>

                <p className="mt-6">
                    <a
                        href={`tel:${property.phoneE164}`}
                        className="inline-flex items-center gap-2 rounded-full bg-brand-green text-white font-semibold px-5 py-2.5 hover:opacity-90"
                    >
                        <Phone className="w-4 h-4" aria-hidden="true" /> Call {property.hostName}: {property.phone}
                    </a>
                </p>
                <FromPriceLine prices={fromPrices} className="mt-4 text-slate-700" />

                {guide.freeNightsDeal && freeNights.enabled && (
                    <aside className="mt-8 rounded-xl border-2 border-green-700 bg-green-50 p-5">
                        <p className="font-serif text-xl font-bold text-green-900">{FREE_NIGHTS_HEADLINE}</p>
                        <p className="mt-1 text-slate-800">{FREE_NIGHTS_DETAIL}</p>
                    </aside>
                )}

                {guide.sections.map(section => (
                    <section key={section.heading} className="mt-10">
                        <h2 className="font-serif text-2xl font-bold text-slate-900 mb-3">{section.heading}</h2>
                        <div className="space-y-4">
                            {section.paragraphs.map((p, i) => (
                                <p key={i} className="text-slate-700 leading-relaxed text-lg">{p}</p>
                            ))}
                        </div>
                        {section.bullets && (
                            <ul className="mt-4 list-disc pl-6 space-y-2 text-slate-700 text-lg">
                                {section.bullets.map(b => <li key={b}>{b}</li>)}
                            </ul>
                        )}
                    </section>
                ))}

                {guide.faqs && guide.faqs.length > 0 && (
                    <section className="mt-10">
                        <h2 className="font-serif text-2xl font-bold text-slate-900 mb-3">Questions guests ask</h2>
                        <div className="space-y-6">
                            {guide.faqs.map(f => (
                                <div key={f.q}>
                                    <h3 className="font-semibold text-slate-900 text-lg">{f.q}</h3>
                                    <p className="mt-1 text-slate-700 leading-relaxed text-lg">{f.a}</p>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {property.amenities.length > 0 && (
                    <section className="mt-12">
                        <h2 className="font-serif text-xl font-bold text-slate-900 mb-4 text-center">At the house</h2>
                        <AmenityList amenities={property.amenities} />
                    </section>
                )}

                <div className="mt-12 pt-8 border-t border-slate-200 text-center">
                    <h2 className="font-serif text-2xl font-bold text-slate-900 mb-2">{guide.ctaHeading}</h2>
                    <p className="text-slate-600 mb-6">{guide.ctaText}</p>
                    <RoomBookingCta
                        bookingStatus={bookingStatus}
                        barPrice={guide.bar === 'house'
                            ? { label: 'House from', price: fromPrices.house }
                            : { label: 'Rooms from', price: fromPrices.room }}
                        callFirst={guide.bar === 'call'}
                    />
                </div>

                <nav aria-label="More about staying here" className="mt-12">
                    <h2 className="text-sm font-bold tracking-widest uppercase text-slate-500 mb-3 text-center">More reasons to stay</h2>
                    <ul className="flex flex-wrap justify-center gap-3">
                        {others.map(g => (
                            <li key={g.slug}>
                                <Link href={`/stay/${g.slug}`} className="inline-block rounded-full border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:border-brand-gold">
                                    {g.label}
                                </Link>
                            </li>
                        ))}
                        <li>
                            <Link href="/rooms" className="inline-block rounded-full border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:border-brand-gold">
                                See the rooms
                            </Link>
                        </li>
                    </ul>
                </nav>
            </article>
        </main>
    );
}
