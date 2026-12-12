import { NextResponse } from 'next/server';
import { requireAdmin, adminErrorResponse } from '@/lib/adminAuth';
import { buildTestAlert, ownerAlertLanguage } from '@/lib/owner-alerts';
import { phoneAlertsReady, pushToOwner } from '@/lib/pushover';

export const dynamic = 'force-dynamic';

/** Whether phone alerts are set up. */
export async function GET(request: Request) {
    try {
        await requireAdmin(request);
        return NextResponse.json({ ready: phoneAlertsReady() });
    } catch (err) {
        return adminErrorResponse(err, 'Failed to check phone alerts');
    }
}

/** Sends a test alert to the owner's phone. */
export async function POST(request: Request) {
    try {
        await requireAdmin(request);
    } catch (err) {
        return adminErrorResponse(err, 'Not allowed');
    }
    try {
        const result = await pushToOwner(buildTestAlert(ownerAlertLanguage()));
        if (result === 'not-set-up') {
            return NextResponse.json({ error: 'Phone alerts are not set up yet.' }, { status: 409 });
        }
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Test alert failed:', err);
        return NextResponse.json({ error: err instanceof Error ? err.message : 'The test alert did not go out.' }, { status: 502 });
    }
}
