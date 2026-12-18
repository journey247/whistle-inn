import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateEmail, getClientIp } from "@/lib/adminAuth";
import { rateLimit } from "@/lib/rateLimit";
import { addToNewsletter } from "@/lib/newsletter";

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    // Rate limit by IP
    const ip = getClientIp(req);
    if (!(await rateLimit(`subscribe:${ip}`, 5, 60_000))) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    let email: unknown;
    try {
        ({ email } = await req.json());
    } catch {
        return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    if (!email || typeof email !== 'string') {
        return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    // Validate format + length
    if (!validateEmail(email)) {
        return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    const clean = email.trim().toLowerCase();
    try {
        await prisma.subscriber.upsert({
            where: { email: clean },
            create: { email: clean },
            update: {}, // already subscribed — silently succeed
        });
    } catch {
        console.error('Subscription error');
        return NextResponse.json({ error: "Subscription failed" }, { status: 500 });
    }

    // Copy to Resend for Broadcasts. Never fails the sign-up: admin can re-sync.
    await addToNewsletter(clean);
    return NextResponse.json({ success: true });
}
