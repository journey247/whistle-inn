import { NextRequest, NextResponse } from 'next/server';
import { sendDueArrivalEmails } from '@/lib/arrival-email';
import { reportFailure } from '@/lib/alerts';

export const dynamic = 'force-dynamic';

/**
 * GET /api/cron/arrival-emails
 *
 * Every 15 minutes: email arrival details to guests checking in within two
 * days (see src/lib/arrival-email.ts). Frequent so that someone who books for
 * tonight gets them in time. Protected by CRON_SECRET like the other crons.
 */
export async function GET(request: NextRequest) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) {
        console.error('[Arrival Cron] CRON_SECRET env var not configured — endpoint is locked');
        return NextResponse.json({ error: 'Cron secret not configured' }, { status: 500 });
    }
    if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        return NextResponse.json({ success: true, ...(await sendDueArrivalEmails()) });
    } catch (error) {
        await reportFailure('Pre-arrival email cron', error);
        return NextResponse.json({ error: 'Arrival email run failed' }, { status: 500 });
    }
}
