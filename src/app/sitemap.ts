import type { MetadataRoute } from 'next';
import { getRooms } from '@/lib/property';
import { SITE_URL } from '@/config/property';
import { GUIDES } from '@/content/guides';
import { FAQ_UPDATED } from '@/content/faq';
import { prisma } from '@/lib/prisma';

// Rooms come from the owner's profile, so a room added in Property setup must
// reach the sitemap without a redeploy.
export const revalidate = 3600;

/**
 * lastModified only where we know when the content really changed: never the
 * build time, which tells search engines nothing and teaches them to ignore
 * the field.
 *  - homepage: latest admin edit to its content blocks or the property profile
 *  - rooms, house rules, cancellation policy: last property profile save
 *    (room copy, house rules and the policy tier all live there)
 *  - guides: the hand-kept `updated` date in src/content/guides.ts
 *  - gallery: photos ship with the code, so no reliable date; left out
 */
async function contentDates(): Promise<{ profile?: Date; home?: Date }> {
    try {
        const [profile, block] = await Promise.all([
            prisma.propertyProfile.findFirst({ select: { updatedAt: true }, orderBy: { updatedAt: 'desc' } }),
            prisma.contentBlock.findFirst({ select: { updatedAt: true }, orderBy: { updatedAt: 'desc' } }),
        ]);
        const p = profile?.updatedAt;
        const b = block?.updatedAt;
        return { profile: p, home: p && b ? (p > b ? p : b) : (p ?? b) };
    } catch {
        // A sitemap without dates is still a valid sitemap.
        return {};
    }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const [rooms, dates] = await Promise.all([getRooms(), contentDates()]);
    const at = (d?: Date) => (d ? { lastModified: d } : {});
    const latest = (a: Date | undefined, b: Date) => (a && a > b ? a : b);

    return [
        {
            url: SITE_URL,
            ...at(dates.home),
            changeFrequency: 'weekly',
            priority: 1,
        },
        {
            url: `${SITE_URL}/gallery`,
            changeFrequency: 'monthly',
            priority: 0.8,
        },
        {
            url: `${SITE_URL}/faq`,
            // Answers mix profile values with fixed text dated FAQ_UPDATED.
            ...at(latest(dates.profile, new Date(FAQ_UPDATED))),
            changeFrequency: 'monthly',
            priority: 0.6,
        },
        {
            url: `${SITE_URL}/privacy`,
            lastModified: new Date('2026-12-08'),
            changeFrequency: 'yearly',
            priority: 0.3,
        },
        {
            url: `${SITE_URL}/house-rules`,
            ...at(dates.profile),
            changeFrequency: 'monthly',
            priority: 0.5,
        },
        {
            url: `${SITE_URL}/cancellation-policy`,
            ...at(dates.profile),
            changeFrequency: 'monthly',
            priority: 0.5,
        },
        {
            url: `${SITE_URL}/rooms`,
            ...at(dates.profile),
            changeFrequency: 'monthly',
            priority: 0.8,
        },
        // One entry per room so each long description can rank on its own
        ...rooms.map(room => ({
            url: `${SITE_URL}/rooms/${room.slug}`,
            ...at(dates.profile),
            changeFrequency: 'monthly' as const,
            priority: 0.7,
        })),
        // Landing pages for what guests search: I-80 closures, trains, events, gold
        ...GUIDES.map(guide => ({
            url: `${SITE_URL}/stay/${guide.slug}`,
            lastModified: guide.updated,
            changeFrequency: 'monthly' as const,
            priority: 0.8,
        })),
    ];
}
