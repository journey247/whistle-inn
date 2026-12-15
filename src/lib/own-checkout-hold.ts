import type { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getStripe, onAccount } from '@/lib/stripe';
import { CHECKOUT_HOLD_MS } from '@/lib/checkout-hold';

/**
 * Lets a guest who left Stripe's page (to change payment method, fix a date)
 * book again straight away.
 *
 * Starting checkout holds the dates for CHECKOUT_HOLD_MS. Without knowing whose
 * hold it is, the site refused the guest their own dates until it ran out. The
 * browser now carries its Stripe session id in an httpOnly cookie: unguessable,
 * so one guest cannot release another's hold.
 */
export const HOLD_COOKIE = 'checkout_hold';

/** The Stripe session this browser last started, or null. */
export function ownHoldSession(request: Request): string | null {
    const match = (request.headers.get('cookie') ?? '').match(/(?:^|;\s*)checkout_hold=(cs_[A-Za-z0-9_]{1,200})(?:;|$)/);
    return match ? match[1] : null;
}

export function rememberHold(response: NextResponse, sessionId: string): void {
    response.cookies.set({
        name: HOLD_COOKIE,
        value: sessionId,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/api',
        maxAge: Math.ceil(CHECKOUT_HOLD_MS / 1000),
    });
}

/**
 * Free the dates held by this browser's earlier, unpaid checkout.
 *
 * Stripe's page is closed first, so the old checkout can never be paid once its
 * dates are released. If it was paid, or Stripe cannot say, the hold stays.
 */
export async function releaseOwnHold(request: Request): Promise<void> {
    const sessionId = ownHoldSession(request);
    if (!sessionId) return;
    try {
        const booking = await prisma.booking.findUnique({
            where: { stripeSessionId: sessionId },
            select: { id: true, status: true, stripeAccountId: true },
        });
        if (booking?.status !== 'pending') return;

        const stripe = getStripe();
        if (stripe && !(await closePaymentPage(stripe, sessionId, booking.stripeAccountId))) return;

        await prisma.booking.updateMany({
            where: { id: booking.id, status: 'pending', stripeSessionId: sessionId },
            data: { status: 'cancelled', expiresAt: null },
        });
    } catch (err) {
        // The conflict check still runs, so the worst case is the old behaviour.
        console.error('Could not release the guest’s earlier checkout hold:', err);
    }
}

/** True once the page can no longer be paid. */
async function closePaymentPage(
    stripe: NonNullable<ReturnType<typeof getStripe>>,
    sessionId: string,
    accountId: string | null,
): Promise<boolean> {
    try {
        await stripe.checkout.sessions.expire(sessionId, {}, onAccount(accountId));
        return true;
    } catch {
        // Only open pages can be expired: it was already expired, or was paid.
        const session = await stripe.checkout.sessions.retrieve(sessionId, {}, onAccount(accountId));
        return session.status === 'expired';
    }
}
