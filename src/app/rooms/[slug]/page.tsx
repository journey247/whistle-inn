import type { Metadata } from 'next';
import { jsonLdString } from '@/lib/request-helpers';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Bed, ChevronLeft, ChevronRight, Home } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getProperty } from '@/lib/property';
import { getBookingStatus } from '@/lib/checkout-settings';
import { absoluteImageUrl } from '@/lib/property-schema';
import { metaDescription } from '@/lib/seo';
import { getFromPrices } from '@/lib/from-price-server';
import { RoomBookingCta } from '@/components/RoomBookingCta';
import { AmenityList } from '@/components/AmenityList';
import { CancellationTimeline } from '@/components/CancellationTimeline';
import { TIERS, policyHeadline } from '@/lib/cancellationPolicy';
import { PROPERTY_DEFAULTS, SITE_URL } from '@/config/property';

// Match the homepage: rebuild at most once a minute so edits made in the admin
// panel appear without turning every visit into a server render.
export const revalidate = 60;

/** Prerender the room pages known at build time; rooms added later render on first visit. */
export async function generateStaticParams() {
    return (await getProperty()).rooms.map(room => ({ slug: room.slug }));
}

/**
 * The room's live nightly price, or null if it is not sold separately (the
 * shared living space) or has no Room row yet. Null renders the page exactly
 * as it looked before per-room booking existed.
 */
async function getRoomPricing(slug: string) {
    try {
        const row = await prisma.room.findUnique({ where: { slug } });
        if (!row || !row.isActive) return null;
        return { weekdayPrice: row.weekdayPrice, weekendPrice: row.weekendPrice, maxGuests: row.maxGuests };
    } catch (error) {
        console.error('Failed to fetch room pricing:', error);
        return null;
    }
}

export async function generateMetadata(
    { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> {
    const { slug } = await params;
    const property = await getProperty();
    const room = property.rooms.find(r => r.slug === slug);
    if (!room) return {};

    // Trim long-form copy down to a usable meta description.
    const description = metaDescription(room.description);
    const title = `${room.title} | ${property.name}, ${property.address.locality} ${property.address.region}`;

    return {
        title,
        description,
        alternates: { canonical: `/rooms/${room.slug}` },
        openGraph: {
            type: 'website',
            siteName: property.name,
            title,
            description,
            url: `/rooms/${room.slug}`,
            images: [{ url: room.ogImage, width: 1200, height: 630, alt: `${room.title} at ${property.name}` }],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [room.ogImage],
        },
    };
}

export default async function RoomPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const property = await getProperty();
    const rooms = property.rooms;
    const position = rooms.findIndex(r => r.slug === slug);
    if (position === -1) notFound();

    const room = rooms[position];
    const [pricing, bookingStatus, fromPrices] = await Promise.all([
        room.bookable ? getRoomPricing(room.slug) : null,
        getBookingStatus(),
        getFromPrices(room.slug),
    ]);

    // Previous / next for walking through the rooms without going back to the index
    const prev = rooms[(position - 1 + rooms.length) % rooms.length];
    const next = rooms[(position + 1) % rooms.length];

    // Long descriptions are authored as plain text; treat blank lines as paragraphs.
    const paragraphs = room.description.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Room',
        name: room.title,
        description: room.description.replace(/\s+/g, ' ').trim(),
        url: `${SITE_URL}/rooms/${room.slug}`,
        image: absoluteImageUrl(room.image, SITE_URL),
        bed: room.beds,
        ...(pricing
            ? {
                  occupancy: { '@type': 'QuantitativeValue', maxValue: pricing.maxGuests },
                  offers: {
                      '@type': 'Offer',
                      price: pricing.weekdayPrice,
                      priceCurrency: 'USD',
                      availability: 'https://schema.org/InStock',
                      url: `${SITE_URL}/rooms/${room.slug}`,
                  },
              }
            : {}),
        containedInPlace: {
            '@type': PROPERTY_DEFAULTS.schemaType ?? 'LodgingBusiness',
            name: property.name,
            url: SITE_URL,
        },
    };

    const breadcrumbs = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: property.name, item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: 'Rooms', item: `${SITE_URL}/rooms` },
            { '@type': 'ListItem', position: 3, name: room.title, item: `${SITE_URL}/rooms/${room.slug}` },
        ],
    };

    return (
        <main className="min-h-screen bg-slate-50">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }}
            />

            {/* Hero */}
            <section className="relative h-[45vh] min-h-[320px] md:h-[60vh]">
                <Image
                    src={room.image}
                    alt={`${room.title} at ${property.name}`}
                    fill
                    priority
                    sizes="100vw"
                    quality={85}
                    className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/25" />

                <nav aria-label="Breadcrumb" className="absolute top-0 inset-x-0 p-4 sm:p-6 flex items-center gap-2 text-sm">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 text-white/90 hover:text-white bg-black/30 backdrop-blur-sm rounded-full px-3 py-1.5 transition-colors"
                    >
                        <Home className="w-3.5 h-3.5" /> Home
                    </Link>
                    <Link
                        href="/rooms"
                        className="inline-flex items-center gap-1.5 text-white/90 hover:text-white bg-black/30 backdrop-blur-sm rounded-full px-3 py-1.5 transition-colors"
                    >
                        All rooms
                    </Link>
                </nav>

                <div className="absolute bottom-0 inset-x-0 p-6 sm:p-10">
                    <div className="max-w-4xl mx-auto">
                        <h1 className="font-serif text-3xl sm:text-5xl font-bold text-white drop-shadow-lg">
                            {room.title}
                        </h1>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <p className="inline-flex items-center gap-2 text-white/90 bg-black/30 backdrop-blur-sm rounded-full px-4 py-1.5 text-sm font-medium">
                                <Bed className="w-4 h-4" /> {room.beds}
                            </p>
                            {pricing && (
                                <p className="inline-flex items-center gap-2 text-slate-900 bg-brand-gold rounded-full px-4 py-1.5 text-sm font-bold">
                                    From ${pricing.weekdayPrice} / night
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Description */}
            <section className="max-w-3xl mx-auto px-6 py-12 sm:py-16">
                <div className="space-y-5">
                    {paragraphs.map((paragraph, i) => (
                        <p key={i} className="text-slate-700 leading-relaxed text-lg">
                            {paragraph}
                        </p>
                    ))}
                </div>

                {property.amenities.length > 0 && (
                    <div className="mt-10">
                        <h2 className="font-serif text-xl font-bold text-slate-900 mb-4 text-center">At the house</h2>
                        <AmenityList amenities={property.amenities} />
                    </div>
                )}

                <div className="mt-10 pt-8 border-t border-slate-200 text-center">
                    <h2 className="font-serif text-2xl font-bold text-slate-900 mb-2">
                        Planning a stay?
                    </h2>
                    <p className="text-slate-600 mb-6">
                        {pricing
                            ? `Book this room on its own from $${pricing.weekdayPrice} a night, or take the whole house.`
                            : 'Rooms are booked together as the whole house — check which dates are open.'}
                    </p>
                    <RoomBookingCta
                        roomSlug={pricing ? room.slug : null}
                        bookingStatus={bookingStatus}
                        barPrice={pricing
                            ? { label: 'This room from', price: fromPrices.room }
                            : { label: 'House from', price: fromPrices.house }}
                    />
                </div>

                <section aria-labelledby="room-cancellation-heading" className="mt-10 p-5 bg-white border border-slate-200 rounded-xl">
                    <h2 id="room-cancellation-heading" className="font-serif text-xl font-bold text-slate-900 mb-1">Cancellation policy</h2>
                    <p className="text-slate-700 mb-4">
                        {TIERS[property.cancellation.tier].label} — {policyHeadline(property.cancellation)}, {TIERS[property.cancellation.tier].airbnbNote}.
                    </p>
                    <CancellationTimeline policy={property.cancellation} />
                    <Link href="/cancellation-policy" className="inline-block mt-4 text-sm font-semibold underline text-slate-900">Full cancellation policy</Link>
                </section>
            </section>

            {/* Prev / next */}
            <nav aria-label="Other rooms" className="max-w-3xl mx-auto px-6 pb-16 grid grid-cols-2 gap-3">
                <Link
                    href={`/rooms/${prev.slug}`}
                    className="group flex items-center gap-3 bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md transition-shadow"
                >
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0 group-hover:text-brand-gold-dark transition-colors" />
                    <span className="min-w-0">
                        <span className="block text-[11px] uppercase tracking-wide text-slate-500">Previous</span>
                        <span className="block text-sm font-semibold text-slate-800 truncate">{prev.title}</span>
                    </span>
                </Link>
                <Link
                    href={`/rooms/${next.slug}`}
                    className="group flex items-center justify-end gap-3 bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md transition-shadow text-right"
                >
                    <span className="min-w-0">
                        <span className="block text-[11px] uppercase tracking-wide text-slate-500">Next</span>
                        <span className="block text-sm font-semibold text-slate-800 truncate">{next.title}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:text-brand-gold-dark transition-colors" />
                </Link>
            </nav>
        </main>
    );
}
