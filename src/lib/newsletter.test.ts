import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake Resend contacts API with an in-memory contact list.
const store = new Map<string, { id: string; email: string; unsubscribed: boolean; segments: Set<string> }>();
let failAll = false;
const err = (name: string) => ({ data: null, error: { name, message: name, statusCode: 422 } });

const contacts = {
    create: vi.fn(async ({ email, unsubscribed, segments }: any) => {
        if (failAll) throw new Error('network');
        if (store.has(email)) return err('validation_error');
        store.set(email, { id: `c${store.size + 1}`, email, unsubscribed: !!unsubscribed, segments: new Set((segments ?? []).map((s: any) => s.id)) });
        return { data: { id: 'x', object: 'contact' }, error: null };
    }),
    get: vi.fn(async ({ email }: any) => (store.has(email) ? { data: store.get(email), error: null } : err('not_found'))),
    update: vi.fn(),
    list: vi.fn(async ({ limit, after, segmentId }: any) => {
        let all = [...store.values()].filter(c => !segmentId || c.segments.has(segmentId));
        if (after) all = all.slice(all.findIndex(c => c.id === after) + 1);
        return { data: { object: 'list', data: all.slice(0, limit), has_more: all.length > limit }, error: null };
    }),
    segments: {
        add: vi.fn(async ({ email, segmentId }: any) => { store.get(email)!.segments.add(segmentId); return { data: { id: 'y' }, error: null }; }),
    },
};
vi.mock('resend', () => ({ Resend: class { contacts = contacts; } }));

const { addToNewsletter, getUnsubscribedEmails } = await import('./newsletter');

beforeEach(() => {
    store.clear();
    failAll = false;
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = 're_test';
    process.env.RESEND_NEWSLETTER_SEGMENT_ID = 'seg_news';
});

describe('addToNewsletter', () => {
    it('adds a new address to the newsletter segment', async () => {
        expect(await addToNewsletter('a@x.com')).toBe('added');
        expect(store.get('a@x.com')?.segments.has('seg_news')).toBe(true);
        expect(store.get('a@x.com')?.unsubscribed).toBe(false);
    });

    it('never re-subscribes someone who unsubscribed', async () => {
        store.set('gone@x.com', { id: 'c9', email: 'gone@x.com', unsubscribed: true, segments: new Set() });
        expect(await addToNewsletter('gone@x.com')).toBe('existing');
        expect(store.get('gone@x.com')?.unsubscribed).toBe(true);
        expect(store.get('gone@x.com')?.segments.has('seg_news')).toBe(true);
        expect(contacts.update).not.toHaveBeenCalled();
    });

    it('skips without an API key and never throws when Resend is down', async () => {
        delete process.env.RESEND_API_KEY;
        expect(await addToNewsletter('a@x.com')).toBe('skipped');
        process.env.RESEND_API_KEY = 're_test';
        failAll = true;
        expect(await addToNewsletter('a@x.com')).toBe('failed');
    });

    it('works without a segment set', async () => {
        delete process.env.RESEND_NEWSLETTER_SEGMENT_ID;
        expect(await addToNewsletter('a@x.com')).toBe('added');
        expect(contacts.create.mock.calls[0][0]).not.toHaveProperty('segments');
    });
});

describe('getUnsubscribedEmails', () => {
    it('collects unsubscribed addresses across pages, lower-cased', async () => {
        for (let i = 0; i < 230; i++) {
            store.set(`p${i}@x.com`, { id: `c${i}`, email: i % 100 === 7 ? `P${i}@X.com` : `p${i}@x.com`, unsubscribed: i % 100 === 7, segments: new Set(['seg_news']) });
        }
        const out = await getUnsubscribedEmails();
        expect(out && [...out].sort()).toEqual(['p107@x.com', 'p207@x.com', 'p7@x.com']);
        expect(contacts.list).toHaveBeenCalledTimes(3);
    });

    it('returns null when Resend is not set up', async () => {
        delete process.env.RESEND_API_KEY;
        expect(await getUnsubscribedEmails()).toBeNull();
    });
});
