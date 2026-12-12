import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/lib/email';
import { escapeHtml } from '@/lib/html';
import { getProperty } from '@/lib/property';
import { formatAddress, type Property } from '@/lib/property-schema';
import { PROPERTY_DEFAULTS } from '@/config/property';
import { formatStayDate } from '@/lib/stay-dates';
import { formatTime } from '@/content/faq';
import { reportFailure } from '@/lib/alerts';

/**
 * Pre-arrival email: two days before check-in, tell the guest how to arrive.
 * Someone who books later than that gets it within about 15 minutes, or in the
 * morning if it is night and they are not arriving today.
 *
 * Off until the owner has written her arrival details and switched it on.
 * It is about a stay the guest paid for, not marketing, so it has no
 * unsubscribe link and ignores marketing opt-outs.
 */

const DAYS_BEFORE = 2;
const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH = 25;
/** Local hours in which a guest who is not arriving today may be emailed. */
const FIRST_HOUR = 9;
const LAST_HOUR = 21;
const TIME_ZONE = 'America/Los_Angeles';
export const ARRIVAL_DETAILS_MAX = 3000;

export type ArrivalSettings = { enabled: boolean; details: string };

export async function getArrivalSettings(): Promise<ArrivalSettings> {
    const row = await prisma.arrivalEmail.findUnique({ where: { id: 'default' } });
    return { enabled: row?.enabled ?? false, details: row?.details ?? '' };
}

export async function saveArrivalSettings(settings: ArrivalSettings): Promise<void> {
    await prisma.arrivalEmail.upsert({
        where: { id: 'default' },
        update: settings,
        create: { id: 'default', ...settings },
    });
}

/** The property's calendar day (as a stored stay date) and hour at an instant. */
function localDay(now: Date): { today: Date; hour: number } {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', {
            timeZone: TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
        }).formatToParts(now).map(p => [p.type, Number(p.value)]),
    );
    return { today: new Date(Date.UTC(parts.year, parts.month - 1, parts.day)), hour: parts.hour };
}

/** Check-in days to email right now. Outside daytime, only guests arriving today. */
export function arrivalWindow(now: Date): { gte: Date; lte: Date } {
    const { today, hour } = localDay(now);
    const daytime = hour >= FIRST_HOUR && hour < LAST_HOUR;
    return { gte: today, lte: daytime ? new Date(today.getTime() + DAYS_BEFORE * DAY_MS) : today };
}

type Stay = { guestName: string; startDate: Date; endDate: Date; roomName: string | null };

export function buildArrivalEmail(property: Property, details: string, stay: Stay): { subject: string; html: string } {
    const firstName = stay.guestName.trim().split(/\s+/)[0] || 'there';
    const address = formatAddress(property.address);
    const mapUrl = PROPERTY_DEFAULTS.links?.googleMaps
        ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    return {
        subject: `Your stay at ${property.name}: how to arrive`,
        html: `
            <p>Hi ${escapeHtml(firstName)},</p>
            <p>We look forward to seeing you at <strong>${escapeHtml(property.name)}</strong>.</p>
            <ul>
              <li><strong>Your booking:</strong> ${escapeHtml(stay.roomName ?? 'The whole house')}</li>
              <li><strong>Check-in:</strong> ${formatStayDate(stay.startDate, 'full')}, after ${formatTime(property.checkinTime)}</li>
              <li><strong>Check-out:</strong> ${formatStayDate(stay.endDate, 'full')}, by ${formatTime(property.checkoutTime)}</li>
              <li><strong>Address:</strong> ${escapeHtml(address)} (<a href="${escapeHtml(mapUrl)}">open map</a>)</li>
            </ul>
            <p><strong>When you arrive</strong></p>
            <p>${escapeHtml(details.trim()).replace(/\r?\n/g, '<br>')}</p>
            <p>Questions? Call ${escapeHtml(property.hostName)} at <a href="tel:${escapeHtml(property.phoneE164)}">${escapeHtml(property.phone)}</a>.</p>
            ${property.houseRules.trim() ? `<p><a href="${escapeHtml(`${property.siteUrl}/house-rules`)}">Read the house rules</a></p>` : ''}
            <p>See you soon!<br>${escapeHtml(property.hostName)}</p>
        `,
    };
}

export type ArrivalRun = { enabled: boolean; sent: number; failed: number };

export async function sendDueArrivalEmails(now = new Date()): Promise<ArrivalRun> {
    const { enabled, details } = await getArrivalSettings();
    if (!enabled || !details.trim()) return { enabled: false, sent: 0, failed: 0 };

    const due = await prisma.booking.findMany({
        where: { status: 'paid', arrivalSentAt: null, startDate: arrivalWindow(now) },
        select: { id: true, email: true, guestName: true, startDate: true, endDate: true, room: { select: { name: true } } },
        orderBy: { startDate: 'asc' },
        take: BATCH,
    });
    if (due.length === 0) return { enabled: true, sent: 0, failed: 0 };

    const property = await getProperty();
    let sent = 0, failed = 0;
    for (const booking of due) {
        // Claim it first so two runs cannot both send. Checking `paid` again
        // here skips a stay cancelled since the list was read.
        const claimed = await prisma.booking.updateMany({
            where: { id: booking.id, status: 'paid', arrivalSentAt: null },
            data: { arrivalSentAt: now },
        });
        if (claimed.count === 0) continue;

        try {
            const email = buildArrivalEmail(property, details, { ...booking, roomName: booking.room?.name ?? null });
            await sendEmail({
                to: booking.email,
                bookingId: booking.id,
                subject: email.subject,
                body: email.html,
                idempotencyKey: `arrival-${booking.id}`,
            });
            sent++;
        } catch (err) {
            failed++;
            // Without this email the guest may not get in: release the claim so
            // the next run retries, and tell us. The idempotency key stops a
            // second copy if the first one did go out.
            await prisma.booking.update({ where: { id: booking.id }, data: { arrivalSentAt: null } });
            await reportFailure('Pre-arrival email', err);
        }
    }
    return { enabled: true, sent, failed };
}
