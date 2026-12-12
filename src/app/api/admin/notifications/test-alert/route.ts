import { NextResponse } from 'next/server';
import { requireAdmin, adminErrorResponse } from '@/lib/adminAuth';
import { buildTestAlert, ownerAlertLanguage } from '@/lib/owner-alerts';
import { pushToOwner } from '@/lib/phone-push';

export const dynamic = 'force-dynamic';

/** Sends a test alert to the phone that asked, and no other. */
export async function POST(request: Request) {
    try {
        await requireAdmin(request);
    } catch (err) {
        return adminErrorResponse(err, 'Not allowed');
    }
    const { endpoint } = await request.json().catch(() => ({}));
    if (typeof endpoint !== 'string' || !endpoint) {
        return NextResponse.json({ error: 'endpoint required' }, { status: 400 });
    }
    try {
        if (await pushToOwner(buildTestAlert(ownerAlertLanguage()), endpoint) === 'not-set-up') {
            return NextResponse.json({ error: 'Alerts are off on this phone. Turn them on first.' }, { status: 409 });
        }
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Test alert failed:', err);
        return NextResponse.json({ error: 'The test alert did not go out. Turn alerts off and on, then try again.' }, { status: 502 });
    }
}
