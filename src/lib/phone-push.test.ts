import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { endpoint: string; p256dh: string; auth: string; adminId: string };
let phones: Row[] = [];
let key: { publicKey: string; privateKey: string } | null = null;
const sendNotification = vi.fn();

vi.mock('web-push', async importOriginal => {
    const real = await importOriginal<typeof import('web-push')>();
    return { generateVAPIDKeys: real.generateVAPIDKeys, sendNotification: (...a: unknown[]) => sendNotification(...a) };
});
vi.mock('./prisma', () => ({
    prisma: {
        pushKey: {
            findUnique: async () => key,
            upsert: async ({ create }: { create: NonNullable<typeof key> }) => (key ??= create),
        },
        phoneSubscription: {
            findMany: async ({ where }: { where?: { endpoint?: string } } = {}) =>
                phones.filter(p => !where?.endpoint || p.endpoint === where.endpoint),
            upsert: async ({ where, create, update }: { where: { endpoint: string }; create: Row; update: Partial<Row> }) => {
                const hit = phones.find(p => p.endpoint === where.endpoint);
                if (hit) Object.assign(hit, update); else phones.push(create);
            },
            deleteMany: async ({ where }: { where: { endpoint: string } }) => { phones = phones.filter(p => p.endpoint !== where.endpoint); },
        },
    },
}));

const { getPublicKey, pushToOwner, savePhone, phoneSchema } = await import('./phone-push');

const sub = (id: string) => ({ endpoint: `https://web.push.apple.com/${id}`, keys: { p256dh: `p-${id}`, auth: `a-${id}` } });
const alert = { title: 'T', lines: ['a', 'b'], url: 'https://thewhistleinn.com/admin?booking=b1', linkText: 'See', html: '' };
const sentTo = () => sendNotification.mock.calls.map(c => c[0].endpoint);

beforeEach(() => {
    phones = [];
    key = null;
    sendNotification.mockReset().mockResolvedValue({ statusCode: 201 });
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getPublicKey', () => {
    it('makes one key pair and keeps using it', async () => {
        const first = await getPublicKey();
        expect(first).toMatch(/^[\w-]{80,}$/);
        expect(await getPublicKey()).toBe(first);
    });

    it('does not store the private key in the clear', async () => {
        await getPublicKey();
        expect(key!.privateKey).toMatch(/^v1:/);
    });
});

describe('pushToOwner', () => {
    it('does nothing until a phone has turned alerts on', async () => {
        expect(await pushToOwner(alert)).toBe('not-set-up');
        expect(sendNotification).not.toHaveBeenCalled();
    });

    it('sends one line per fact, opening the booking on whichever address she uses', async () => {
        await getPublicKey();
        await savePhone(sub('nora'), 'admin1');
        expect(await pushToOwner(alert)).toBe('sent');
        const [target, payload, options] = sendNotification.mock.calls[0];
        expect(target).toEqual(sub('nora'));
        expect(JSON.parse(payload)).toEqual({ title: 'T', body: 'a\nb', url: '/admin?booking=b1' });
        expect(options).toMatchObject({ urgency: 'high', timeout: expect.any(Number) });
        expect(options.vapidDetails.privateKey).not.toMatch(/^v1:/);
    });

    it('keeps outside links whole', async () => {
        await getPublicKey();
        await savePhone(sub('nora'), 'admin1');
        await pushToOwner({ ...alert, url: 'https://www.airbnb.com/hosting' });
        expect(JSON.parse(sendNotification.mock.calls[0][1]).url).toBe('https://www.airbnb.com/hosting');
    });

    it('reaches the other phones, forgets a dead one, and says so', async () => {
        await getPublicKey();
        await savePhone(sub('old'), 'admin1');
        await savePhone(sub('nora'), 'admin1');
        sendNotification.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
        await expect(pushToOwner(alert)).rejects.toThrow(/stopped accepting/);
        expect(sentTo()).toEqual([sub('old').endpoint, sub('nora').endpoint]);
        expect(phones.map(p => p.endpoint)).toEqual([sub('nora').endpoint]);
    });

    it('keeps a phone after a passing error', async () => {
        await getPublicKey();
        await savePhone(sub('nora'), 'admin1');
        sendNotification.mockRejectedValueOnce(Object.assign(new Error('busy'), { statusCode: 503 }));
        await expect(pushToOwner(alert)).rejects.toThrow(/503/);
        expect(phones).toHaveLength(1);
    });

    it('sends a test to one phone only', async () => {
        await getPublicKey();
        await savePhone(sub('mine'), 'admin2');
        await savePhone(sub('nora'), 'admin1');
        await pushToOwner(alert, sub('mine').endpoint);
        expect(sentTo()).toEqual([sub('mine').endpoint]);
    });
});

it('saves the same phone once', async () => {
    await savePhone(sub('nora'), 'admin1');
    await savePhone(sub('nora'), 'admin2');
    expect(phones).toHaveLength(1);
    expect(phones[0].adminId).toBe('admin2');
});

describe('phoneSchema', () => {
    it.each(['https://web.push.apple.com/x', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/x'])('accepts %s', endpoint => {
        expect(phoneSchema.safeParse({ ...sub('x'), endpoint }).success).toBe(true);
    });
    it.each(['http://web.push.apple.com/x', 'https://169.254.169.254/x', 'https://push.apple.com.evil.test/x', 'https://evilpush.apple.com/x', 'nope'])('refuses %s', endpoint => {
        expect(phoneSchema.safeParse({ ...sub('x'), endpoint }).success).toBe(false);
    });
});
