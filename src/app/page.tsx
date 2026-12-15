// src/app/page.tsx - Server Component
import { prisma } from "@/lib/prisma";
import { jsonLdString } from '@/lib/request-helpers';
import PageClient from "@/components/PageClient";
import { PROPERTY_DEFAULTS, SITE_URL } from '@/config/property';
import { getWholeHouseRates } from '@/lib/pricing-server';
import { getFromPrices } from '@/lib/from-price-server';
import { getProperty } from '@/lib/property';
import { getBookingStatus } from '@/lib/checkout-settings';
import { photoSrc } from '@/lib/photos';
import type { Metadata } from 'next';
import { absoluteImageUrl, type Property } from '@/lib/property-schema';

// ISR: rebuild the page at most once a minute so admin content edits appear
// without making every visit a server render. Previously this was overridden
// by a force-dynamic on the same file (and another in the root layout), which
// opted the whole site out of static generation and CDN caching.
export const revalidate = 60;

export const metadata: Metadata = {
    alternates: { canonical: '/' },
};

async function getContent() {
    try {
        const blocks = await prisma.contentBlock.findMany();
        const contentMap: Record<string, string> = {};
        blocks.forEach(b => {
            contentMap[b.key] = photoSrc(b.value);
        });
        return contentMap;
    } catch (error) {
        console.error("Failed to fetch content:", error);
        return {};
    }
}

/**
 * Structured data so Google can surface the property as a lodging result.
 *
 * Google weights a complete address heavily for local/lodging results, and
 * cross-checks it against what is visible on the page — so keep this in step
 * with the contact details shown in the footer.
 *
 * `geo` comes from the Google Business Profile pin (config), so both agree.
 */
function lodgingJsonLd(property: Property, priceRange: string | null) {
    const links = PROPERTY_DEFAULTS.links ?? {};
    const sameAs = [links.facebook, links.airbnb].filter((u): u is string => Boolean(u));
    return {
        '@context': 'https://schema.org',
        '@type': PROPERTY_DEFAULTS.schemaType ?? 'LodgingBusiness',
        name: property.name,
        description: property.description,
        url: SITE_URL,
        image: [`${SITE_URL}/og-image.jpg`, ...property.heroImages.slice(0, 5).map(img => absoluteImageUrl(img.src, SITE_URL))],
        telephone: property.phoneE164,
        address: {
            '@type': 'PostalAddress',
            streetAddress: property.address.street,
            addressLocality: property.address.locality,
            addressRegion: property.address.region,
            postalCode: property.address.postalCode,
            addressCountry: property.address.country,
        },
        ...(PROPERTY_DEFAULTS.geo && {
            geo: { '@type': 'GeoCoordinates', ...PROPERTY_DEFAULTS.geo },
        }),
        ...(links.googleMaps && { hasMap: links.googleMaps }),
        ...(sameAs.length > 0 && { sameAs }),
        ...(priceRange && { priceRange }),
        checkinTime: property.checkinTime,
        checkoutTime: property.checkoutTime,
        // Same test as the FAQ: only stated when the house rules say so.
        ...(/\bno pets\b/i.test(property.houseRules) && { petsAllowed: false }),
        numberOfRooms: property.bedrooms,
        amenityFeature: property.amenities.map(name => (
            { '@type': 'LocationFeatureSpecification', name, value: true }
        )),
    };
}

/** "$110–$650" from today's cheapest room night to the whole house's weekend night; null if unreadable. */
async function getPriceRange(): Promise<string | null> {
    try {
        const [rooms, house] = await Promise.all([
            prisma.room.findMany({ where: { isActive: true }, select: { weekdayPrice: true, weekendPrice: true } }),
            getWholeHouseRates(),
        ]);
        const nights = [...rooms.flatMap(r => [r.weekdayPrice, r.weekendPrice]), house.weekday, house.weekend]
            .filter(n => Number.isFinite(n) && n > 0);
        if (nights.length === 0) return null;
        return `$${Math.min(...nights)}–$${Math.max(...nights)}`;
    } catch {
        return null;
    }
}

export default async function Page() {
    const [content, property, bookingStatus, priceRange, fromPrices] = await Promise.all([getContent(), getProperty(), getBookingStatus(), getPriceRange(), getFromPrices()]);

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: jsonLdString(lodgingJsonLd(property, priceRange)) }}
            />
            <PageClient content={content} bookingStatus={bookingStatus} fromPrices={fromPrices} googleUrl={PROPERTY_DEFAULTS.links?.googleMaps} />
        </>
    );
}
