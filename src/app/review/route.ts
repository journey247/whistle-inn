import { NextResponse } from 'next/server';
import { getFollowupSettings } from '@/lib/followups';

export const dynamic = 'force-dynamic';

/**
 * GET /review — short, easy-to-type link (texts, QR card in the house) that
 * opens Google's "write a review" box for the inn.
 *
 * Reads the same Review link Nora sets for the post-stay email, so there is
 * one place to change it. Falls back to the Google place ID if that setting
 * is blank. 307, not permanent, so a changed setting takes effect at once.
 */
const FALLBACK = 'https://search.google.com/local/writereview?placeid=ChIJ_-pZiWafm4ARgOHFeW4xjqM';

export async function GET() {
    let url = FALLBACK;
    try {
        url = (await getFollowupSettings()).reviewUrl || FALLBACK;
    } catch {
        // DB down: still send the guest to Google.
    }
    return NextResponse.redirect(url, 307);
}
