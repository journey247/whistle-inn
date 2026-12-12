import { prisma } from './prisma';
import { sendEmail } from './email';
import { pushToOwner } from './phone-push';
import { reportFailure } from './alerts';
import {
  buildAirbnbReminder, buildOwnerAlert, ownerAlertLanguage,
  type OwnerAlert, type OwnerAlertKind, type OwnerAlertStay,
} from './owner-alerts';

/**
 * Telling the owner about bookings: a pop-up on her phone, an email, and the
 * bell in the admin panel. The wording lives in owner-alerts.ts.
 *
 * Nothing is sent when a guest merely starts paying. That used to go out as
 * "New Booking Received!", for bookings that often never happened.
 */
export enum NotificationType {
  BOOKING_REQUESTED = 'booking_requested',
  BOOKING_CANCELLED = 'booking_cancelled',
  PAYMENT_SUCCESS = 'payment_success',
  PAYMENT_FAILED = 'payment_failed',
  ADMIN_PRICE_CHANGE = 'admin_price_change',
}

type BookingEvent = Exclude<NotificationType, NotificationType.ADMIN_PRICE_CHANGE>;

const KIND: Record<BookingEvent, OwnerAlertKind> = {
  [NotificationType.BOOKING_REQUESTED]: 'requested',
  [NotificationType.BOOKING_CANCELLED]: 'cancelled',
  [NotificationType.PAYMENT_SUCCESS]: 'paid',
  [NotificationType.PAYMENT_FAILED]: 'payment_failed',
};

type NotifiableBooking = {
  id: string;
  guestName: string;
  guestCount: number;
  totalPrice: number;
  startDate: Date;
  endDate: Date;
  roomId: string | null;
};

/** Each channel stands alone: a failed email must not stop the phone alert, or the reverse. */
async function deliver(type: BookingEvent, bookingId: string, alerts: OwnerAlert[]) {
  const ownerEmail = process.env.ADMIN_EMAIL;
  const [main] = alerts;

  const pushAll = async () => {
    // One after the other, so they arrive in order. A failure on one phone
    // must not keep the next alert from the others.
    const errors: unknown[] = [];
    for (const alert of alerts) await pushToOwner(alert).catch(err => errors.push(err));
    if (errors.length) throw errors[0];
  };

  const channels: [string, Promise<unknown>][] = [
    ['phone', pushAll()],
    ['in_app', prisma.notification.create({
      data: {
        type,
        title: main.title,
        message: main.lines.join(' · '),
        recipientEmail: ownerEmail,
        data: { bookingId },
        read: false,
      },
    })],
  ];
  if (ownerEmail) {
    channels.push(['email', sendEmail({
      to: ownerEmail,
      subject: main.title,
      body: alerts.map(a => a.html).join('<hr style="margin:24px 0">'),
      bookingId,
    })]);
  } else {
    console.warn('ADMIN_EMAIL is not set: the owner gets no booking emails');
  }

  const results = await Promise.allSettled(channels.map(([, sent]) => sent));
  for (const [i, result] of results.entries()) {
    // Silence would look exactly like "no bookings" to the owner, so tell us.
    if (result.status === 'rejected') await reportFailure(`Owner ${channels[i][0]} alert`, result.reason);
  }

  const successCount = results.filter(r => r.status === 'fulfilled').length;
  await prisma.notificationLog.create({
    data: {
      type,
      channels: channels.map(([name]) => name).join(','),
      recipientEmail: ownerEmail,
      data: { bookingId },
      successCount,
      failureCount: results.length - successCount,
      sentAt: new Date(),
    },
  });
}

async function notifyOwner(type: BookingEvent, booking: NotifiableBooking, amount: number) {
  const lang = ownerAlertLanguage();
  const room = booking.roomId
    ? await prisma.room.findUnique({ where: { id: booking.roomId }, select: { name: true } })
    : null;
  const stay: OwnerAlertStay = {
    id: booking.id,
    guestName: booking.guestName,
    guestCount: booking.guestCount,
    amount,
    startDate: booking.startDate,
    endDate: booking.endDate,
    roomName: room?.name ?? null,
  };

  const alerts = [buildOwnerAlert(KIND[type], stay, lang)];
  // Only someone who also lists on a connected channel has dates to block there.
  if (type === NotificationType.PAYMENT_SUCCESS && (await prisma.iCalFeed.count()) > 0) {
    alerts.push(buildAirbnbReminder(stay, lang));
  }
  await deliver(type, booking.id, alerts);
}

export async function notifyAdminOfBooking(
  type: NotificationType.BOOKING_REQUESTED | NotificationType.BOOKING_CANCELLED,
  booking: NotifiableBooking,
) {
  await notifyOwner(type, booking, booking.totalPrice);
}

export async function notifyAdminOfPayment(
  type: NotificationType.PAYMENT_SUCCESS | NotificationType.PAYMENT_FAILED,
  booking: NotifiableBooking,
  amount: number,
) {
  await notifyOwner(type, booking, amount);
}

/** Admin changes go to the bell only: the owner made them herself. */
export async function notifyAdminOfChange(
  type: NotificationType.ADMIN_PRICE_CHANGE,
  oldValue: unknown,
  newValue: unknown,
  adminUser = 'System',
) {
  await prisma.notification.create({
    data: {
      type,
      title: 'Pricing Updated',
      message: `Pricing updated: ${oldValue} → ${newValue}`,
      recipientEmail: process.env.ADMIN_EMAIL,
      data: { oldValue: String(oldValue), newValue: String(newValue), adminUser },
      read: false,
    },
  });
}
