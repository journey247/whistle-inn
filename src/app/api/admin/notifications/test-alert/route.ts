import { after, NextResponse } from 'next/server';
import { requireAdmin, adminErrorResponse } from '@/lib/adminAuth';
import { reportFailure } from '@/lib/alerts';
import { buildTestAlert, ownerAlertLanguage } from '@/lib/owner-alerts';
import { hasAlerts, pushToOwner } from '@/lib/phone-push';

export const dynamic = 'force-dynamic';

/**
 * Time to lock the phone, so the owner sees the alert arrive on a locked
 * screen. Waited here because a locked phone pauses the page.
 */
const DELAY_MS = 10_000;

/** Sends a test alert to the phone that asked, and no other, after DELAY_MS. */
export async function POST(request: Request) {
    try {
        await requireAdmin(request);
        const { endpoint } = await request.json().catch(() => ({}));
        if (typeof endpoint !== 'string' || !endpoint) {
            return NextResponse.json({ error: 'endpoint required' }, { status: 400 });
        }
        if (!(await hasAlerts(endpoint))) {
            return NextResponse.json({ error: 'Alerts are off on this phone. Turn them on first.' }, { status: 409 });
        }
        after(async () => {
            await new Promise(resolve => setTimeout(resolve, DELAY_MS));
            try {
                await pushToOwner(buildTestAlert(ownerAlertLanguage()), endpoint);
            } catch (err) {
                await reportFailure('Test phone alert', err);
            }
        });
        return NextResponse.json({ success: true });
    } catch (err) {
        return adminErrorResponse(err, 'The test alert did not go out.');
    }
}
