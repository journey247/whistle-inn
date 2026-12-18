import { Resend } from 'resend';

/**
 * Newsletter contacts live in Resend so the owner can write and send issues
 * with Resend Broadcasts (its editor, unsubscribe links and stats). Our
 * Subscriber table stays the record of who signed up; Resend holds whether
 * they have since unsubscribed.
 *
 * RESEND_NEWSLETTER_SEGMENT_ID (optional) puts new contacts in that Resend
 * segment, the list a broadcast is sent to.
 */

function client(): Resend | null {
    const key = process.env.RESEND_API_KEY;
    return key ? new Resend(key) : null;
}

function segmentId(): string | undefined {
    return process.env.RESEND_NEWSLETTER_SEGMENT_ID?.trim() || undefined;
}

export type SyncResult = 'added' | 'existing' | 'skipped' | 'failed';

/**
 * Add one address to Resend. Never throws: the sign-up is already saved in
 * our database, and the admin "Sync to Resend" button can retry.
 * An address that already exists is left as it is, so someone who
 * unsubscribed is not quietly subscribed again.
 */
export async function addToNewsletter(email: string): Promise<SyncResult> {
    const resend = client();
    if (!resend) return 'skipped';
    const seg = segmentId();
    try {
        const created = await resend.contacts.create({
            email,
            unsubscribed: false,
            ...(seg ? { segments: [{ id: seg }] } : {}),
        });
        if (!created.error) return 'added';

        // Most likely the contact already exists. Make sure it is in the
        // newsletter segment; its unsubscribed flag is not touched.
        const existing = await resend.contacts.get({ email });
        if (existing.error) {
            console.error('[newsletter] Resend contact create failed:', created.error.name);
            return 'failed';
        }
        if (seg) {
            const added = await resend.contacts.segments.add({ email, segmentId: seg });
            if (added.error && added.error.name !== 'validation_error') {
                console.error('[newsletter] Resend segment add failed:', added.error.name);
                return 'failed';
            }
        }
        return 'existing';
    } catch {
        console.error('[newsletter] Resend request failed');
        return 'failed';
    }
}

/**
 * Who has unsubscribed, by lower-cased email. null when Resend is not set up
 * or cannot be reached, so the admin view can say so instead of guessing.
 */
export async function getUnsubscribedEmails(): Promise<Set<string> | null> {
    const resend = client();
    if (!resend) return null;
    const seg = segmentId();
    const out = new Set<string>();
    let after: string | undefined;
    try {
        for (let page = 0; page < 50; page++) {
            const res = await resend.contacts.list({ limit: 100, ...(seg ? { segmentId: seg } : {}), ...(after ? { after } : {}) });
            if (res.error) return null;
            for (const c of res.data.data) if (c.unsubscribed) out.add(c.email.toLowerCase());
            if (!res.data.has_more || res.data.data.length === 0) break;
            after = res.data.data[res.data.data.length - 1].id;
        }
        return out;
    } catch {
        return null;
    }
}
