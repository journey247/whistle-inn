import { NextResponse } from 'next/server';
import { requireAdmin, adminErrorResponse } from '@/lib/adminAuth';
import { ARRIVAL_DETAILS_MAX, buildArrivalEmail, getArrivalSettings, saveArrivalSettings } from '@/lib/arrival-email';
import { getProperty } from '@/lib/property';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        await requireAdmin(request);
        return NextResponse.json(await getArrivalSettings());
    } catch (err) {
        return adminErrorResponse(err, 'Could not load the arrival email');
    }
}

/** Save the owner's arrival details and the on/off switch. */
export async function PUT(request: Request) {
    try {
        await requireAdmin(request);
        const { enabled, details } = await request.json();
        if (typeof enabled !== 'boolean' || typeof details !== 'string') {
            return NextResponse.json({ error: 'Invalid settings' }, { status: 400 });
        }
        if (details.length > ARRIVAL_DETAILS_MAX) {
            return NextResponse.json({ error: `Please keep it under ${ARRIVAL_DETAILS_MAX} characters.` }, { status: 400 });
        }
        if (enabled && !details.trim()) {
            return NextResponse.json({ error: 'Write what guests need to know first.' }, { status: 400 });
        }
        const settings = { enabled, details: details.trim() };
        await saveArrivalSettings(settings);
        return NextResponse.json(settings);
    } catch (err) {
        return adminErrorResponse(err, 'Could not save the arrival email');
    }
}

/** The email as a guest would see it, with made-up stay details. Sends nothing. */
export async function POST(request: Request) {
    try {
        await requireAdmin(request);
        const { details } = await request.json();
        if (typeof details !== 'string' || details.length > ARRIVAL_DETAILS_MAX) {
            return NextResponse.json({ error: 'Invalid details' }, { status: 400 });
        }
        const day = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);
        return NextResponse.json(buildArrivalEmail(await getProperty(), details, {
            guestName: 'Maria Example', startDate: day(2), endDate: day(4), roomName: null,
        }));
    } catch (err) {
        return adminErrorResponse(err, 'Could not show the email');
    }
}
