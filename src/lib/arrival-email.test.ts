import { beforeEach, describe, expect, it, vi } from 'vitest';

const findUnique = vi.fn(), upsert = vi.fn(), findMany = vi.fn(), updateMany = vi.fn(), update = vi.fn();
const sendEmail = vi.fn(), reportFailure = vi.fn(), requireAdmin = vi.fn();
vi.mock('@/lib/prisma', () => ({ prisma: { arrivalEmail: { findUnique, upsert }, booking: { findMany, updateMany, update } } }));
vi.mock('@/lib/email', () => ({ sendEmail }));
vi.mock('@/lib/alerts', () => ({ reportFailure }));
vi.mock('@/lib/adminAuth', () => ({ requireAdmin, adminErrorResponse: () => new Response('{}', { status: 401 }) }));
vi.mock('@/lib/property', async () => {
    const { PROPERTY_DEFAULTS, SITE_URL } = await import('@/config/property');
    return { getProperty: async () => ({ ...PROPERTY_DEFAULTS, siteUrl: SITE_URL, houseRules: 'No smoking' }) };
});

const { arrivalWindow, sendDueArrivalEmails } = await import('./arrival-email');
const { GET: cron } = await import('@/app/api/cron/arrival-emails/route');
const { GET, PUT } = await import('@/app/api/admin/arrival-email/route');

const days = (w: { gte: Date; lte: Date }) => [w.gte, w.lte].map(d => d.toISOString().slice(0, 10));
const guest = {
    id: 'b1', email: 'guest@example.test', guestName: 'Ana <b>Lopez</b>', room: { name: 'The Train Room' },
    startDate: new Date('2027-01-12T00:00:00Z'), endDate: new Date('2027-01-13T00:00:00Z'),
};
const NOON = new Date('2027-01-10T20:00:00Z');

beforeEach(() => {
    vi.clearAllMocks();
    findUnique.mockResolvedValue({ enabled: true, details: 'Door code 1234\n<script>x</script>' });
    findMany.mockResolvedValue([guest]);
    updateMany.mockResolvedValue({ count: 1 });
    sendEmail.mockResolvedValue({});
    requireAdmin.mockResolvedValue({});
});

describe('who is due', () => {
    it('by day: check-ins from today to two days out', () => {
        expect(days(arrivalWindow(NOON))).toEqual(['2027-01-10', '2027-01-12']);
    });
    it('uses the Pacific day, and at night only guests arriving today', () => {
        // 06:00Z on the 11th is 10pm on the 10th in Alta.
        expect(days(arrivalWindow(new Date('2027-01-11T06:00:00Z')))).toEqual(['2027-01-10', '2027-01-10']);
    });
    it('starts at 9am and follows daylight saving time', () => {
        expect(days(arrivalWindow(new Date('2027-07-10T15:59:00Z')))[1]).toBe('2027-07-10');
        expect(days(arrivalWindow(new Date('2027-07-10T16:00:00Z')))[1]).toBe('2027-07-12');
    });
});

describe('sending', () => {
    it('only looks at paid bookings not yet emailed', async () => {
        await sendDueArrivalEmails(NOON);
        expect(findMany.mock.calls[0][0].where).toMatchObject({ status: 'paid', arrivalSentAt: null });
    });
    it('sends the stay and the details, with all typed text escaped', async () => {
        expect(await sendDueArrivalEmails(NOON)).toEqual({ enabled: true, sent: 1, failed: 0 });
        const { to, body } = sendEmail.mock.calls[0][0];
        expect(to).toBe('guest@example.test');
        for (const text of ['The Train Room', 'Tuesday, January 12, 2027, after 3:00 pm', 'Door code 1234<br>', '33800 Alta', '/house-rules']) {
            expect(body).toContain(text);
        }
        expect(body).not.toContain('<script>');
        expect(body).not.toContain('<b>Lopez');
    });
    it('sends nothing when off, or when there are no details', async () => {
        for (const row of [null, { enabled: false, details: 'x' }, { enabled: true, details: '  ' }]) {
            findUnique.mockResolvedValue(row);
            expect((await sendDueArrivalEmails(NOON)).enabled).toBe(false);
        }
        expect(sendEmail).not.toHaveBeenCalled();
    });
    it('skips a booking another run took, or that was just cancelled', async () => {
        updateMany.mockResolvedValue({ count: 0 });
        await sendDueArrivalEmails(NOON);
        expect(updateMany.mock.calls[0][0].where).toEqual({ id: 'b1', status: 'paid', arrivalSentAt: null });
        expect(sendEmail).not.toHaveBeenCalled();
    });
    it('after a failure, alerts us and leaves the booking to be retried without a double send', async () => {
        sendEmail.mockRejectedValueOnce(new Error('Resend down'));
        expect(await sendDueArrivalEmails(NOON)).toMatchObject({ sent: 0, failed: 1 });
        expect(update).toHaveBeenCalledWith({ where: { id: 'b1' }, data: { arrivalSentAt: null } });
        expect(reportFailure).toHaveBeenCalledOnce();
        await sendDueArrivalEmails(NOON);
        const keys = sendEmail.mock.calls.map(c => c[0].idempotencyKey);
        expect(keys).toEqual(['arrival-b1', 'arrival-b1']);
    });
});

describe('access', () => {
    const put = (body: object) => PUT(new Request('http://localhost/x', { method: 'PUT', body: JSON.stringify(body) }));
    it('the cron needs its secret', async () => {
        vi.stubEnv('CRON_SECRET', 's3cret');
        const res = await cron(new Request('http://localhost/x') as never);
        expect(res.status).toBe(401);
        expect(findMany).not.toHaveBeenCalled();
    });
    it('only an admin can read or change the details', async () => {
        requireAdmin.mockRejectedValue(new Error('no'));
        const res = await GET(new Request('http://localhost/x'));
        expect(res.status).toBe(401);
        expect(await res.text()).not.toContain('1234');
        expect((await put({ enabled: true, details: 'x' })).status).toBe(401);
        expect(upsert).not.toHaveBeenCalled();
    });
    it('cannot be switched on while empty', async () => {
        expect((await put({ enabled: true, details: ' ' })).status).toBe(400);
        expect((await put({ enabled: true, details: 'Use the side door' })).status).toBe(200);
        expect(upsert).toHaveBeenCalledOnce();
    });
});
