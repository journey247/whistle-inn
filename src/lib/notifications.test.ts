import { beforeEach, expect, it, vi } from 'vitest';

const sendEmail = vi.fn(), pushToOwner = vi.fn(), reportFailure = vi.fn();
const feedCount = vi.fn();
vi.mock('./email', () => ({ sendEmail }));
vi.mock('./phone-push', () => ({ pushToOwner }));
vi.mock('./alerts', () => ({ reportFailure }));
vi.mock('./property', () => ({ getProperty: async () => ({ name: 'Inn' }) }));
vi.mock('./prisma', () => ({
    prisma: {
        room: { findUnique: async () => ({ name: 'Tree House Room' }) },
        iCalFeed: { count: feedCount },
        notification: { create: async () => ({}) },
        notificationLog: { create: async () => ({}) },
    },
}));
const { notifyAdminOfBooking, notifyAdminOfPayment, NotificationType } = await import('./notifications');

const booking = {
    id: 'b1', guestName: 'Maria Lopez', email: 'm@example.com', guestCount: 2, totalPrice: 108, roomId: 'r1',
    startDate: new Date('2026-12-12T00:00:00Z'), endDate: new Date('2026-12-13T00:00:00Z'),
};
const titles = () => pushToOwner.mock.calls.map(c => c[0].title);

beforeEach(() => {
    vi.stubEnv('ADMIN_EMAIL', 'owner@example.test');
    vi.stubEnv('OWNER_LANGUAGE', 'es');
    sendEmail.mockReset().mockResolvedValue({});
    pushToOwner.mockReset().mockResolvedValue('sent');
    reportFailure.mockReset();
    feedCount.mockReset().mockResolvedValue(1);
});

it('a paid booking sends one clear alert, then the Airbnb reminder', async () => {
    await notifyAdminOfPayment(NotificationType.PAYMENT_SUCCESS, booking, 108);
    expect(titles()).toEqual(['🟢 NUEVA RESERVA: PAGADA', '🟠 BLOQUEA ESTAS FECHAS EN AIRBNB']);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].subject).toBe('🟢 NUEVA RESERVA: PAGADA');
    expect(sendEmail.mock.calls[0][0].body).toContain('Tree House Room');
});

it('skips the Airbnb reminder when no channel is connected', async () => {
    feedCount.mockResolvedValue(0);
    await notifyAdminOfPayment(NotificationType.PAYMENT_SUCCESS, booking, 108);
    expect(titles()).toEqual(['🟢 NUEVA RESERVA: PAGADA']);
});

it('a cancellation sends one alert', async () => {
    await notifyAdminOfBooking(NotificationType.BOOKING_CANCELLED, booking);
    expect(titles()).toEqual(['🔴 RESERVA CANCELADA']);
});

it('still emails when the phone alert fails, and tells us', async () => {
    pushToOwner.mockRejectedValue(new Error('down'));
    await notifyAdminOfPayment(NotificationType.PAYMENT_SUCCESS, booking, 108);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(reportFailure).toHaveBeenCalled();
});

it('still alerts her phone when the email fails', async () => {
    sendEmail.mockRejectedValue(new Error('down'));
    await notifyAdminOfBooking(NotificationType.BOOKING_CANCELLED, booking);
    expect(pushToOwner).toHaveBeenCalledTimes(1);
});

it('still sends the Airbnb reminder when the first alert fails on one phone', async () => {
    pushToOwner.mockRejectedValueOnce(new Error('old phone'));
    await notifyAdminOfPayment(NotificationType.PAYMENT_SUCCESS, booking, 108);
    expect(titles()).toEqual(['🟢 NUEVA RESERVA: PAGADA', '🟠 BLOQUEA ESTAS FECHAS EN AIRBNB']);
    expect(reportFailure).toHaveBeenCalledTimes(1);
});
