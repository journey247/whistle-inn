import { describe, expect, it, vi } from 'vitest';

const requireAdmin = vi.fn();
vi.mock('@/lib/adminAuth', () => ({ requireAdmin: (...a: unknown[]) => requireAdmin(...a) }));

const { GET } = await import('./route');
const call = () => GET(new Request('http://localhost/api/admin/auth/session'));

describe('GET /api/admin/auth/session', () => {
    it('answers 200 signedIn:false for a guest, so no 401 shows in their console', async () => {
        requireAdmin.mockRejectedValueOnce(new Error('Unauthorized'));
        const res = await call();
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ signedIn: false });
    });

    it('answers signedIn:true for a signed-in admin', async () => {
        requireAdmin.mockResolvedValueOnce({ sub: 'a1', email: 'a@example.test', role: 'admin' });
        expect(await (await call()).json()).toEqual({ signedIn: true });
    });
});
