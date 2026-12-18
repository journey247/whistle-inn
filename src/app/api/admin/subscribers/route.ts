import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { addToNewsletter, getUnsubscribedEmails } from "@/lib/newsletter";

export const dynamic = 'force-dynamic';

/**
 * GET: newsletter sign-ups, each marked unsubscribed if Resend says so.
 * `resendConnected` is false when Resend could not be read, and then no one
 * is marked unsubscribed (we don't know).
 */
export async function GET(request: Request) {
    // Subscriber emails are personal data — admin only.
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const [subscribers, unsubscribed] = await Promise.all([
            prisma.subscriber.findMany({ orderBy: { createdAt: "desc" } }),
            getUnsubscribedEmails(),
        ]);
        return NextResponse.json({
            resendConnected: unsubscribed !== null,
            subscribers: subscribers.map((s: { id: string; email: string; createdAt: Date }) => ({
                id: s.id,
                email: s.email,
                createdAt: s.createdAt,
                unsubscribed: unsubscribed?.has(s.email.toLowerCase()) ?? false,
            })),
        });
    } catch (error) {
        console.error('Database error:', error);
        return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
}

/** POST: copy every sign-up to Resend (safe to repeat; never re-subscribes anyone). */
export async function POST(request: Request) {
    try {
        await requireAdmin(request);
    } catch {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!process.env.RESEND_API_KEY) {
        return NextResponse.json({ error: 'Resend is not set up' }, { status: 503 });
    }

    const subscribers = await prisma.subscriber.findMany({ select: { email: true } });
    const counts = { added: 0, existing: 0, failed: 0 };
    for (const [i, { email }] of subscribers.entries()) {
        // Resend allows a few requests a second; one address can take up to three.
        if (i > 0) await new Promise(r => setTimeout(r, 1500));
        const r = await addToNewsletter(email);
        if (r === 'added' || r === 'existing' || r === 'failed') counts[r]++;
    }
    return NextResponse.json(counts);
}
