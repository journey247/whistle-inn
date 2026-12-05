import type { CheckoutSettings } from '@/lib/checkout-settings';

/**
 * What the "online booking is paused" banner needs. Safe for anyone to read.
 * Kept free of server imports so the banner (a client component) can use it.
 */
export type BookingStatus = { paused: boolean; name: string; phone: string };

export function toBookingStatus(s: Pick<CheckoutSettings, 'onlineCheckoutEnabled' | 'contactName' | 'contactPhone'>): BookingStatus {
    return { paused: s.onlineCheckoutEnabled !== true, name: s.contactName, phone: s.contactPhone };
}
