import type { OwnerAlert } from '@/lib/owner-alerts';

/**
 * Pop-up alerts on the owner's phone, through the Pushover app.
 *
 * Off until PUSHOVER_APP_TOKEN and PUSHOVER_USER_KEY are set. The user key can
 * be several keys separated by commas, to alert more than one phone.
 * API: https://pushover.net/api
 */
const TIMEOUT_MS = 8_000;

export function phoneAlertsReady(): boolean {
    return Boolean(process.env.PUSHOVER_APP_TOKEN?.trim() && process.env.PUSHOVER_USER_KEY?.trim());
}

/** Throws with Pushover's own reason when it refuses the message. */
export async function pushToOwner(alert: OwnerAlert): Promise<'sent' | 'not-set-up'> {
    if (!phoneAlertsReady()) return 'not-set-up';

    const res = await fetch('https://api.pushover.net/1/messages.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            token: process.env.PUSHOVER_APP_TOKEN!.trim(),
            user: process.env.PUSHOVER_USER_KEY!.replace(/\s/g, ''),
            // Pushover refuses anything longer.
            title: alert.title.slice(0, 250),
            message: alert.lines.join('\n').slice(0, 1024),
            url: alert.url,
            url_title: alert.linkText,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const reply: { status?: number; errors?: string[] } = await res.json().catch(() => ({}));
    if (!res.ok || reply.status !== 1) {
        throw new Error(`Pushover refused the alert (${res.status}): ${reply.errors?.join('; ') || 'no reason given'}`);
    }
    return 'sent';
}
