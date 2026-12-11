import { describe, it, expect, vi, beforeEach } from 'vitest';

// A checkout that crashes is a guest who could not pay. These tests pin down
// that such a crash reaches us as an alert, while a normal "dates taken"
// answer does not.

const rateLimit = vi.fn();
const reportFailure = vi.fn();
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/rateLimit', () => ({ rateLimit: (...a: unknown[]) => rateLimit(...a) }));
vi.mock('@/lib/alerts', () => ({ reportFailure: (...a: unknown[]) => reportFailure(...a) }));

import { POST } from './route';

function request() {
    return new Request('https://example.test/api/checkout_sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ startDate: '2027-01-10', endDate: '2027-01-11' }),
    });
}

describe('POST /api/checkout_sessions failure alerts', () => {
    beforeEach(() => {
        rateLimit.mockReset();
        reportFailure.mockReset().mockResolvedValue(undefined);
    });

    it('alerts and answers 500 when checkout crashes', async () => {
        const boom = new Error('database unreachable');
        rateLimit.mockRejectedValue(boom);

        const res = await POST(request());

        expect(res.status).toBe(500);
        expect(reportFailure).toHaveBeenCalledWith('Checkout', boom);
    });

    it('does not alert when the dates were simply taken', async () => {
        rateLimit.mockRejectedValue(Object.assign(new Error('taken'), { code: 'CONFLICT' }));

        const res = await POST(request());

        expect(res.status).toBe(409);
        expect(reportFailure).not.toHaveBeenCalled();
    });
});
