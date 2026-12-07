// src/app/page.tsx - Server Component
import { prisma } from "@/lib/prisma";
import { jsonLdString } from '@/lib/request-helpers';
import PageClient from "@/components/PageClient";
import { SITE_URL } from '@/config/property';
import { getProperty } from '@/lib/property';
import { getBookingStatus } from '@/lib/checkout-settings';
import { photoSrc } from '@/lib/photos';
import type { Metadata } from 'next';
import type { Property } from '@/lib/property-schema';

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
 * `geo` is still omitted rather than guessed; add the real lat/long when known.
 */
function lodgingJsonLd(property: Property) {
    return {
        '@context': 'https://schema.org',
        '@type': 'LodgingBusiness',
        name: property.name,
        description: property.description,
        url: SITE_URL,
        image: `${SITE_URL}/og-image.jpg`,
        telephone: property.phoneE164,
        address: {
            '@type': 'PostalAddress',
            streetAddress: property.address.street,
            addressLocality: property.address.locality,
            addressRegion: property.address.region,
            postalCode: property.address.postalCode,
            addressCountry: property.address.country,
        },
        checkinTime: property.checkinTime,
        checkoutTime: property.checkoutTime,
        // Add `petsAllowed` once confirmed.
        numberOfRooms: property.bedrooms,
        amenityFeature: property.amenities.map(name => (
            { '@type': 'LocationFeatureSpecification', name, value: true }
        )),
    };
}

export default async function Page() {
    const [content, property, bookingStatus] = await Promise.all([getContent(), getProperty(), getBookingStatus()]);

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: jsonLdString(lodgingJsonLd(property)) }}
            />
            <PageClient content={content} bookingStatus={bookingStatus} />
        </>
    );
}
