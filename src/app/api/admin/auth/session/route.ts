import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/auth/session → { signedIn: boolean }
 *
 * Public pages ask this to decide whether to show inline-edit controls. It
 * answers 200 either way, so a signed-out guest's browser console doesn't log
 * a 401 on every page. The admin dashboard keeps using /api/admin/auth/me.
 */
export async function GET(request: Request) {
    let signedIn = false;
    try {
        await requireAdmin(request, { allowWithout2fa: true });
        signedIn = true;
    } catch {
        signedIn = false;
    }
    return NextResponse.json({ signedIn }, { headers: { 'Cache-Control': 'no-store' } });
}
