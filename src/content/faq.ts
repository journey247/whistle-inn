/**
 * Guest FAQ at /faq. Answers that can change in admin (times, guest count,
 * cancellation tier, pets) are built from the live property profile so this
 * page can never contradict the house rules or the cancellation policy.
 * Everything else is fixed fact about the house; bump FAQ_UPDATED when editing.
 */
import type { Property } from '@/lib/property-schema';
import { policyHeadline } from '@/lib/cancellationPolicy';
import { FREE_NIGHTS_DETAIL } from '@/lib/free-nights';
import { quietHours } from '@/lib/house-facts';

export const FAQ_UPDATED = '2026-12-12';

export type FaqItem = { q: string; a: string; link?: { href: string; label: string } };

/** "16:00" → "4:00 pm" */
export function formatTime(hhmm: string): string {
    const [h, m] = hhmm.split(':').map(Number);
    const hour = h % 12 || 12;
    return `${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export function buildFaq(p: Property, offers: { freeNights?: boolean } = {}): FaqItem[] {
    const noPets = /\bno pets\b/i.test(p.houseRules);
    return [
        {
            q: 'What are check-in and check-out times?',
            a: `Check-in is after ${formatTime(p.checkinTime)} and check-out is by ${formatTime(p.checkoutTime)}.`,
        },
        {
            q: 'Can I book a single room, or only the whole house?',
            a: `Either. Book one room, or take the whole house for your group: it sleeps up to ${p.maxGuests}.`,
            link: { href: '/rooms', label: 'See the rooms' },
        },
        ...(offers.freeNights ? [{
            q: 'Is there a deal for longer stays?',
            a: `Yes: stay 7 nights, pay for 5. ${FREE_NIGHTS_DETAIL} You don’t need a code. It can’t be combined with a promo code; you get whichever saves more.`,
        }] : []),
        {
            q: 'Is breakfast included?',
            a: 'No, breakfast isn’t served. Guests share a full kitchen for their own meals.',
        },
        {
            q: 'Are pets allowed?',
            a: noPets
                ? 'No, pets aren’t allowed.'
                : `Ask ${p.hostName} before you book.`,
            link: { href: '/house-rules', label: 'House rules' },
        },
        {
            q: 'Will I hear the trains?',
            a: 'Yes. The inn has great views of a working main line over Donner Pass, and trains run day and night. Most guests love it; light sleepers may want earplugs.',
            link: { href: '/stay/train-watching', label: 'Train watching at the inn' },
        },
        {
            q: 'Is the pool heated?',
            a: `The saltwater pool can be heated by request, for an extra charge. Ask ${p.hostName} about heating when you book. There is no lifeguard, and children must be supervised at all times.`,
            link: { href: '/stay/summer-pool-weekends', label: 'The pool and backyard' },
        },
        {
            q: 'Is there parking?',
            a: 'Yes, parking on site is free.',
        },
        {
            q: 'Is there air conditioning?',
            a: 'No, the house doesn’t have air conditioning. Keep that in mind for a summer stay if you feel the heat.',
        },
        {
            q: 'Can I host a party or event?',
            a: `Only with written OK from The Whistle Inn ahead of time. Call ${p.hostName} to talk through your plans. Quiet hours are ${quietHours(p.houseRules)}.`,
            link: { href: '/stay/events', label: 'Parties and events' },
        },
        {
            q: 'What is the cancellation policy?',
            a: `${policyHeadline(p.cancellation)}. Use the link in your confirmation email to cancel; it shows your exact refund first.`,
            link: { href: '/cancellation-policy', label: 'Full cancellation policy' },
        },
        {
            q: 'What if I-80 closes because of snow?',
            a: `The inn is right off I-80 in Alta, below Donner Summit. If a storm closes the road, call ${p.hostName} about a room for tonight, and check Caltrans QuickMap (quickmap.dot.ca.gov) for road conditions.`,
            link: { href: '/stay/i-80-road-closure-lodging', label: 'I-80 closure lodging' },
        },
        {
            q: 'How do I reach the host?',
            a: `Call ${p.hostName} at ${p.phone} or email ${p.email}.`,
        },
    ];
}
