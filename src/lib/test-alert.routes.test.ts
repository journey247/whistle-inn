import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// The test alert waits so the owner can lock her phone and see it arrive there.
// The wait is on the server: a locked phone pauses the page.

const pushToOwner = vi.fn(), hasAlerts = vi.fn(), reportFailure = vi.fn();
let later: (() => Promise<void>) | null = null;
vi.mock('next/server', async importOriginal => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: (task: () => Promise<void>) => { later = task; },
}));
vi.mock('@/lib/adminAuth', () => ({ requireAdmin: async () => ({ sub: 'a1' }), adminErrorResponse: vi.fn() }));
vi.mock('@/lib/phone-push', () => ({ pushToOwner, hasAlerts }));
vi.mock('@/lib/alerts', () => ({ reportFailure }));
const { POST } = await import('@/app/api/admin/notifications/test-alert/route');

const send = () => POST(new Request('http://localhost/api/admin/notifications/test-alert', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: 'e1' }),
}));

beforeEach(() => {
    vi.useFakeTimers();
    later = null;
    pushToOwner.mockReset().mockResolvedValue('sent');
    hasAlerts.mockReset().mockResolvedValue(true);
    reportFailure.mockReset();
});
afterEach(() => { vi.useRealTimers(); });

it('answers at once, then sends to that phone 10 seconds later', async () => {
    expect((await send()).status).toBe(200);
    const done = later!();
    await vi.advanceTimersByTimeAsync(9_900);
    expect(pushToOwner).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    await done;
    expect(pushToOwner).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'e1');
});

it('says straight away when alerts are off on this phone', async () => {
    hasAlerts.mockResolvedValue(false);
    expect((await send()).status).toBe(409);
    expect(later).toBeNull();
});

it('reports a test that could not be sent', async () => {
    pushToOwner.mockRejectedValue(new Error('refused'));
    await send();
    const done = later!();
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(reportFailure).toHaveBeenCalledTimes(1);
});
