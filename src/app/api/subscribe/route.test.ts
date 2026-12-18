import { beforeEach, expect, it, vi } from 'vitest';

const saved: string[] = [];
let dbDown = false;
const addToNewsletter = vi.fn(async (_email: string) => 'added');

vi.mock('@/lib/prisma', () => ({
    prisma: {
        subscriber: {
            upsert: async ({ create }: any) => {
                if (dbDown) throw new Error('db');
                saved.push(create.email);
                return create;
            },
        },
    },
}));
vi.mock('@/lib/rateLimit', () => ({ rateLimit: async () => true }));
vi.mock('@/lib/adminAuth', () => ({ getClientIp: () => '1.1.1.1', validateEmail: (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim()) }));
vi.mock('@/lib/newsletter', () => ({ addToNewsletter: (e: string) => addToNewsletter(e) }));

const { POST } = await import('./route');
const req = (body: unknown) => new Request('http://x/api/subscribe', { method: 'POST', body: JSON.stringify(body) }) as any;

beforeEach(() => { saved.length = 0; dbDown = false; addToNewsletter.mockClear(); });

it('saves the address lower-cased and copies it to Resend', async () => {
    const res = await POST(req({ email: '  Guest@Example.COM ' }));
    expect(res.status).toBe(200);
    expect(saved).toEqual(['guest@example.com']);
    expect(addToNewsletter).toHaveBeenCalledWith('guest@example.com');
});

it('still succeeds when Resend fails, because the sign-up is saved', async () => {
    addToNewsletter.mockResolvedValueOnce('failed');
    expect((await POST(req({ email: 'a@b.co' }))).status).toBe(200);
});

it('rejects a bad address without saving or calling Resend', async () => {
    expect((await POST(req({ email: 'nope' }))).status).toBe(400);
    expect(saved).toEqual([]);
    expect(addToNewsletter).not.toHaveBeenCalled();
});

it('does not call Resend when the database save fails', async () => {
    dbDown = true;
    expect((await POST(req({ email: 'a@b.co' }))).status).toBe(500);
    expect(addToNewsletter).not.toHaveBeenCalled();
});
