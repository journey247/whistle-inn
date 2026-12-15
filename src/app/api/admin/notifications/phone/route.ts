import { NextResponse } from 'next/server';
import { requireAdmin, adminErrorResponse } from '@/lib/adminAuth';
import { forgetPhone, getPublicKey, phoneSchema, savePhone } from '@/lib/phone-push';

export const dynamic = 'force-dynamic';

/** The key a phone needs to turn alerts on. */
export async function GET(request: Request) {
    try {
        await requireAdmin(request);
        return NextResponse.json({ publicKey: await getPublicKey() });
    } catch (err) {
        return adminErrorResponse(err, 'Failed to load phone alerts');
    }
}

/** Turns alerts on for this phone. */
export async function POST(request: Request) {
    try {
        const admin = await requireAdmin(request);
        const phone = phoneSchema.safeParse(await request.json().catch(() => null));
        if (!phone.success) return NextResponse.json({ error: 'This phone cannot get alerts.' }, { status: 400 });
        await savePhone(phone.data, admin.sub);
        return NextResponse.json({ success: true });
    } catch (err) {
        return adminErrorResponse(err, 'Failed to turn alerts on');
    }
}

/** Turns alerts off for this phone. */
export async function DELETE(request: Request) {
    try {
        await requireAdmin(request);
        const { endpoint } = await request.json().catch(() => ({}));
        if (typeof endpoint !== 'string') return NextResponse.json({ error: 'endpoint required' }, { status: 400 });
        await forgetPhone(endpoint);
        return NextResponse.json({ success: true });
    } catch (err) {
        return adminErrorResponse(err, 'Failed to turn alerts off');
    }
}
