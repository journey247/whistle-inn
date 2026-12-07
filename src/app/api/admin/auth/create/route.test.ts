import { beforeEach, describe, expect, it, vi } from 'vitest';

const adminUser = { count: vi.fn(), findUnique: vi.fn(), create: vi.fn() };
vi.mock('@/lib/prisma', () => ({ prisma: { adminUser } }));
vi.mock('@/lib/rateLimit', () => ({ rateLimit: async () => true }));

const { POST } = await import('./route');

const post = (body: unknown) => POST(new Request('http://localhost/api/admin/auth/create', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}));

const valid = { email: 'owner@example.test', password: 'long-enough-pw', key: 'test-setup-key' };

beforeEach(() => {
    vi.stubEnv('SETUP_KEY', 'test-setup-key');
    adminUser.count.mockReset();
    adminUser.findUnique.mockReset().mockResolvedValue(null);
    adminUser.create.mockReset().mockImplementation(async ({ data }) => ({ id: 'u1', email: data.email }));
});

describe('POST /api/admin/auth/create', () => {
    it('creates the first admin with the right key', async () => {
        adminUser.count.mockResolvedValue(0);
        const res = await post(valid);
        expect(res.status).toBe(200);
        expect(adminUser.create).toHaveBeenCalledOnce();
    });

    it('refuses once any admin exists, even with the right key', async () => {
        adminUser.count.mockResolvedValue(1);
        const res = await post({ ...valid, email: 'someone-else@example.test' });
        expect(res.status).toBe(403);
        expect(adminUser.create).not.toHaveBeenCalled();
    });

    it('refuses a wrong key', async () => {
        adminUser.count.mockResolvedValue(0);
        const res = await post({ ...valid, key: 'test-setup-kez' });
        expect(res.status).toBe(403);
        expect(adminUser.create).not.toHaveBeenCalled();
    });
});
