import { generateVAPIDKeys, sendNotification } from 'web-push';
import { z } from 'zod';
import { prisma } from './prisma';
import { PROPERTY_DEFAULTS, SITE_URL } from '@/config/property';
import { decryptSecret, encryptSecret } from './totp';
import type { OwnerAlert } from './owner-alerts';

/**
 * Pop-up alerts on the owner's phone, sent by this site itself (Web Push).
 *
 * On an iPhone this works only after the admin page is added to the Home
 * Screen and opened from there. Alerts are encrypted to the phone, so Apple
 * and Google carry them but cannot read them.
 */
const TIMEOUT_MS = 8_000;
/** How long Apple or Google hold an alert for a phone that is off. */
const TTL_SECONDS = 3 * 24 * 60 * 60;
const KEY_ID = 'default';

/** The browsers' own push services. The server posts to these addresses, so nothing else is allowed. */
const PUSH_HOST = /^(web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;

export const phoneSchema = z.object({
    endpoint: z.string().max(1024).refine(value => {
        try {
            const url = new URL(value);
            return url.protocol === 'https:' && !url.port && PUSH_HOST.test(url.hostname);
        } catch {
            return false;
        }
    }, 'Not a known push service'),
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type Phone = z.infer<typeof phoneSchema>;

/**
 * The site's public key, which a phone needs to turn alerts on. Made on first
 * use. It must never change: phones accept alerts only from the key they
 * signed up with.
 */
export async function getPublicKey(): Promise<string> {
    const existing = await prisma.pushKey.findUnique({ where: { id: KEY_ID } });
    if (existing) return existing.publicKey;
    const fresh = generateVAPIDKeys();
    const saved = await prisma.pushKey.upsert({
        where: { id: KEY_ID },
        update: {},
        create: { id: KEY_ID, publicKey: fresh.publicKey, privateKey: encryptSecret(fresh.privateKey) },
    });
    return saved.publicKey;
}

export async function savePhone(phone: Phone, adminId: string): Promise<void> {
    const data = { p256dh: phone.keys.p256dh, auth: phone.keys.auth, adminId };
    await prisma.phoneSubscription.upsert({
        where: { endpoint: phone.endpoint },
        update: data,
        create: { endpoint: phone.endpoint, ...data },
    });
}

export async function forgetPhone(endpoint: string): Promise<void> {
    await prisma.phoneSubscription.deleteMany({ where: { endpoint } });
}

/** Whether this phone has alerts on. */
export async function hasAlerts(endpoint: string): Promise<boolean> {
    return (await prisma.phoneSubscription.findMany({ where: { endpoint } })).length > 0;
}

/** Links to this site go out without the address, so they open inside the app she installed. */
function linkFor(url: string): string {
    return url.startsWith(`${SITE_URL}/`) ? url.slice(SITE_URL.length) : url;
}

/**
 * Sends to every phone with alerts on, or only to `endpoint`. Tries them all
 * before throwing, so one bad phone never silences the others.
 */
export async function pushToOwner(alert: OwnerAlert, endpoint?: string): Promise<'sent' | 'not-set-up'> {
    const phones = await prisma.phoneSubscription.findMany({ where: endpoint ? { endpoint } : {} });
    if (phones.length === 0) return 'not-set-up';
    const key = await prisma.pushKey.findUnique({ where: { id: KEY_ID } });
    if (!key) throw new Error('Phone alerts have no signing key');

    const payload = JSON.stringify({ title: alert.title, body: alert.lines.join('\n'), url: linkFor(alert.url) });
    const options = {
        vapidDetails: {
            // Apple refuses a localhost contact address.
            subject: SITE_URL.startsWith('https://') ? SITE_URL : PROPERTY_DEFAULTS.siteUrl,
            publicKey: key.publicKey,
            privateKey: decryptSecret(key.privateKey),
        },
        TTL: TTL_SECONDS,
        urgency: 'high' as const,
        timeout: TIMEOUT_MS,
    };

    const problems: string[] = [];
    await Promise.all(phones.map(async phone => {
        try {
            await sendNotification({ endpoint: phone.endpoint, keys: { p256dh: phone.p256dh, auth: phone.auth } }, payload, options);
        } catch (err) {
            const status = (err as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) {
                await forgetPhone(phone.endpoint);
                problems.push('a phone stopped accepting alerts; turn them on again on that phone');
            } else {
                problems.push(`${new URL(phone.endpoint).hostname} answered ${status ?? (err instanceof Error ? err.message : 'nothing')}`);
            }
        }
    }));
    if (problems.length) throw new Error(`Phone alert failed for ${problems.length} of ${phones.length}: ${problems.join('; ')}`);
    return 'sent';
}
