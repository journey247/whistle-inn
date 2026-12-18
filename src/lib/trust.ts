import { policyHeadline } from '@/lib/cancellationPolicy';
import { isAllowedImageSrc, type CancellationPolicy } from '@/lib/property-schema';

/**
 * Proof shown to guests before they book: ratings, quotes, the host and the
 * booking terms. Ratings, quotes and bio are typed by the owner in
 * Admin → Website, so a blank or unusable value hides that piece rather than
 * showing something broken or untrue.
 */

type Content = Record<string, string | undefined>;
const read = (content: Content, key: string) => content[key]?.trim() ?? '';

export type Rating = { rating: string; count: number };

export function readRating(content: Content, site: 'google' | 'airbnb'): Rating | null {
    const raw = read(content, `${site}_rating`);
    const rawCount = read(content, `${site}_review_count`);
    if (!/^\d(\.\d{1,2})?$/.test(raw) || !/^\d{1,6}$/.test(rawCount)) return null;
    const value = Number(raw);
    const count = Number(rawCount);
    if (value < 1 || value > 5 || count < 1) return null;
    return { rating: raw.includes('.') ? raw : `${raw}.0`, count };
}

export type Quote = { text: string; name: string; source: string };

export function readQuotes(content: Content): Quote[] {
    return [1, 2, 3]
        .map(n => ({
            // The page adds its own quotation marks.
            text: read(content, `review_${n}_text`).replace(/^["“]+|["”]+$/g, '').trim(),
            name: read(content, `review_${n}_name`),
            source: read(content, `review_${n}_source`),
        }))
        .filter(q => q.text && q.name);
}

export type Host = { bio: string; photo: string | null };

export function readHost(content: Content): Host | null {
    const bio = read(content, 'host_bio');
    if (!bio) return null;
    const photo = read(content, 'host_photo');
    return { bio, photo: photo && isAllowedImageSrc(photo) ? photo : null };
}

export type TrustPoint = { kind: 'payment' | 'cancellation' | 'permit'; text: string };

export function trustPoints({ checkoutOnline, cancellation, permit }: {
    checkoutOnline: boolean;
    /** Null where the dated policy is already on screen. */
    cancellation: CancellationPolicy | null;
    permit: string;
}): TrustPoint[] {
    const points: TrustPoint[] = [];
    if (checkoutOnline) points.push({ kind: 'payment', text: 'Secure payment by Stripe' });
    if (cancellation) points.push({ kind: 'cancellation', text: policyHeadline(cancellation) });
    if (permit) points.push({ kind: 'permit', text: `Short-term rental permit ${permit}` });
    return points;
}
