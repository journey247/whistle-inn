import { describe, it, expect } from 'vitest';
import {
    TIERS, calculateRefund, policyHeadline, policyTimeline, policySentence, policyEmailBlock, nightsBetween, type PaidBreakdown,
} from './cancellationPolicy';
import type { CancellationTier } from './property-schema';

// 4 nights at $200 = $800 rent, $150 cleaning, 10% tax on rent + cleaning ($95). Paid $1,045.
const paid: PaidBreakdown = { total: 1045, nights: 4, cleaningFee: 150, poolHeatFee: 0, tax: 95, taxableAmount: 950 };
// Dec 20, 3:00 pm in California is 23:00 UTC.
const stay = { day: new Date('2026-12-20T00:00:00Z'), time: '15:00' };
const checkIn = new Date('2026-12-20T23:00:00Z');
const longAgo = new Date('2026-10-01T00:00:00Z');
const daysBefore = (d: number) => new Date(checkIn.getTime() - d * 86_400_000);
const refund = (tier: CancellationTier, now: Date, booked = longAgo, p = paid) =>
    calculateRefund(p, stay, booked, now, { tier });

describe('Moderate (Airbnb: full refund until 5 days before; then host keeps 1 night + 50% of the rest)', () => {
    it('refunds everything 5 or more days out', () => {
        expect(refund('moderate', daysBefore(5))).toMatchObject({ tier: 'full', refundAmount: 1045 });
    });

    it('keeps 1 night + 50% of the other 3 nights and their tax; returns the cleaning fee', () => {
        // Kept: $200 + 1.5 × $200 = $500 rent, tax on it $50. Back: $300 rent + $150 cleaning + $45 tax.
        expect(refund('moderate', daysBefore(3))).toMatchObject({ tier: 'half', refundAmount: 495 });
    });

    it('still refunds something an hour before check-in', () => {
        expect(refund('moderate', new Date(checkIn.getTime() - 3_600_000)).refundAmount).toBe(495);
    });

    it('after check-in keeps nights used, 1 more night, 50% of the rest, and the cleaning fee', () => {
        // 1.5 days in: 2 nights used + 1 + 0.5 × 1 = 3.5 nights ($700), cleaning $150, tax $85. Back $110.
        const now = new Date(checkIn.getTime() + 1.5 * 86_400_000);
        expect(refund('moderate', now)).toMatchObject({ tier: 'half', refundAmount: 110 });
    });

    it('returns pool heating before check-in like the cleaning fee', () => {
        const withPool = { ...paid, total: 1045 + 330, poolHeatFee: 300, tax: 125, taxableAmount: 1250 };
        // Kept: $500 rent + $50 tax. Everything else back.
        expect(refund('moderate', daysBefore(3), longAgo, withPool).refundAmount).toBe(825);
    });
});

describe('Flexible (full refund until 1 day before; then the first night is kept)', () => {
    it('refunds everything a day or more out', () => {
        expect(refund('flexible', daysBefore(1)).refundAmount).toBe(1045);
    });
    it('keeps one night and its tax inside the last day', () => {
        expect(refund('flexible', new Date(checkIn.getTime() - 12 * 3_600_000)).refundAmount).toBe(825);
    });
});

describe('Firm and Limited (50% of nights back, then none under 7 days)', () => {
    it('Firm refunds everything 30+ days out', () => {
        expect(refund('firm', daysBefore(30)).refundAmount).toBe(1045);
    });
    it('Firm returns 50% of nights + cleaning from 7 to 30 days', () => {
        // Kept $400 rent + $40 tax.
        expect(refund('firm', daysBefore(10)).refundAmount).toBe(605);
    });
    it('Limited returns only cleaning + its tax under 7 days', () => {
        expect(refund('limited', daysBefore(5))).toMatchObject({ tier: 'half', refundAmount: 165 });
    });
    it('Limited refunds everything 14+ days out, 50% of nights from 7 to 14', () => {
        expect(refund('limited', daysBefore(14)).refundAmount).toBe(1045);
        expect(refund('limited', daysBefore(8)).refundAmount).toBe(605);
    });
    it('gives nothing back after check-in', () => {
        expect(refund('firm', new Date(checkIn.getTime() + 3_600_000))).toMatchObject({ tier: 'none', refundAmount: 0 });
    });
});

describe('24-hour grace period (every tier)', () => {
    it('gives a full refund within 24 hours of booking when check-in is 7+ days away', () => {
        const now = daysBefore(10);
        expect(refund('firm', now, new Date(now.getTime() - 2 * 3_600_000)).refundAmount).toBe(1045);
    });
    it('does not apply after 24 hours', () => {
        const now = daysBefore(10);
        expect(refund('firm', now, new Date(now.getTime() - 30 * 3_600_000)).refundAmount).toBe(605);
    });
    it('does not apply when check-in is under 7 days away', () => {
        const now = daysBefore(3);
        expect(refund('moderate', now, new Date(now.getTime() - 3_600_000)).refundAmount).toBe(495);
    });
});

describe('money edges', () => {
    it('handles a tax-exempt stay', () => {
        const exempt = { total: 950, nights: 4, cleaningFee: 150, poolHeatFee: 0, tax: 0, taxableAmount: 0 };
        expect(refund('moderate', daysBefore(3), longAgo, exempt).refundAmount).toBe(450);
    });
    it('rounds to cents and never refunds more than was paid', () => {
        const odd = { total: 1000.01, nights: 3, cleaningFee: 100, poolHeatFee: 0, tax: 0, taxableAmount: 0 };
        const r = refund('moderate', daysBefore(2), longAgo, odd);
        expect(Math.round(r.refundAmount * 100)).toBe(r.refundAmount * 100);
        expect(r.refundAmount).toBeLessThanOrEqual(1000.01);
        // Rent $900.01 / 3 nights; kept 2 nights' worth = $600.01 (rounded). Back $400.
        expect(r.refundAmount).toBe(400);
    });
    it('treats a cleaning fee larger than the stay as no rent, not a negative', () => {
        const odd = { total: 100, nights: 2, cleaningFee: 500, poolHeatFee: 0, tax: 0, taxableAmount: 0 };
        expect(refund('moderate', daysBefore(2), longAgo, odd).refundAmount).toBe(100);
    });
});

describe('what guests read', () => {
    const early = new Date('2026-11-01T12:00:00Z');
    it('dates the timeline from check-in', () => {
        expect(policyHeadline({ tier: 'moderate' }, stay, early)).toBe('Free cancellation before Dec 15, 3:00 PM');
        expect(policyHeadline({ tier: 'firm' }, stay, early)).toBe('Free cancellation before Nov 20, 3:00 PM');
        expect(policyTimeline({ tier: 'moderate' }, stay, early).map(s => s.when)).toEqual(['Before Dec 15, 3:00 PM', 'Before Dec 20, 3:00 PM']);
    });
    it('never offers a deadline that has already passed', () => {
        const dec17 = new Date('2026-12-17T15:00:00Z'); // 3 days before a Dec 20 check-in
        expect(policyHeadline({ tier: 'moderate' }, stay, dec17)).toBe('Partial refund if cancelled before Dec 20, 3:00 PM');
        expect(policyTimeline({ tier: 'moderate' }, stay, dec17).map(s => s.when)).toEqual(['Before Dec 20, 3:00 PM']);

        const dec01 = new Date('2026-12-01T15:00:00Z'); // firm: free window closed Nov 20
        expect(policyHeadline({ tier: 'firm' }, stay, dec01)).toBe('Partial refund if cancelled before Dec 13, 3:00 PM');
        expect(policyTimeline({ tier: 'firm' }, stay, dec01).map(s => s.when)).toEqual(['Before Dec 13, 3:00 PM', 'Before Dec 20, 3:00 PM']);

        expect(policyHeadline({ tier: 'firm' }, stay, dec17)).toMatch(/^Nights are non-refundable/);
        expect(policyTimeline({ tier: 'firm' }, stay, dec17).map(s => s.title)).toEqual(['No refund of nights']);
    });
    it('switches over on the deadline day itself', () => {
        const dec15 = new Date('2026-12-15T23:00:00Z');
        expect(policyTimeline({ tier: 'moderate' }, stay, dec15).map(s => s.title)).toEqual(['Partial refund']);
        expect(policyTimeline({ tier: 'moderate' }, stay, new Date(dec15.getTime() - 1)).map(s => s.title))
            .toEqual(['Full refund', 'Partial refund']);
    });
    it('speaks in days when there is no date', () => {
        expect(policyHeadline({ tier: 'moderate' })).toBe('Free cancellation until 5 days before check-in');
        expect(policyTimeline({ tier: 'limited' }).map(s => s.when)).toEqual([
            '14+ days before check-in', 'Less than 14 days before check-in', 'Less than 7 days before check-in',
        ]);
    });
    it('names the tier in emails', () => {
        expect(policySentence({ tier: 'moderate' })).toMatch(/^Moderate cancellation policy: full refund if cancelled at least 5 days before check-in\./);
        const block = policyEmailBlock({ tier: 'moderate' }, stay, 'https://example.com', early);
        expect(block).toContain('Before Dec 15');
        expect(block).toContain('https://example.com/cancellation-policy');
    });
    it('counts nights between stay dates', () => {
        expect(nightsBetween(stay.day, new Date('2026-12-24T00:00:00Z'))).toBe(4);
    });
});

describe('Flexible (48 hours)', () => {
    const p = { tier: 'flexible48' as const };
    const dec10 = { day: new Date('2026-12-10T00:00:00Z'), time: '15:00' };
    // One room, one night, $110 + 8% tax, no cleaning fee: the Dec 7 cancellation that got nothing back under Moderate.
    const oneNight: PaidBreakdown = { total: 118.8, nights: 1, cleaningFee: 0, poolHeatFee: 0, tax: 8.8, taxableAmount: 110 };
    const booked = new Date('2026-12-07T23:50:18Z');
    it('refunds everything when cancelled 48+ hours before check-in', () => {
        const r = calculateRefund(oneNight, dec10, booked, new Date('2026-12-07T23:55:00Z'), p);
        expect(r.tier).toBe('full');
        expect(r.refundAmount).toBe(118.8);
    });
    it('keeps the first night inside 48 hours', () => {
        const r = calculateRefund(paid, stay, new Date('2026-11-01T00:00:00Z'), new Date('2026-12-19T12:00:00Z'), p);
        // 4 nights at $200: keep 1 night ($200) + its tax ($20). Paid $1,045.
        expect(r.refundAmount).toBe(825);
    });
    it('reads 48 hours, not 2 days, and does not claim to be an Airbnb tier', () => {
        expect(policyHeadline(p)).toBe('Free cancellation until 48 hours before check-in');
        expect(policyTimeline(p, dec10, booked).map(s => s.when)).toEqual(['Before Dec 8, 3:00 PM', 'Before Dec 10, 3:00 PM']);
        expect(TIERS.flexible48.airbnbNote).toMatch(/48 hours instead of 24/);
    });
});

describe('deadlines fall at check-in time at the inn', () => {
    const at = (iso: string) => refund('flexible', new Date(iso)).refundAmount;
    it('matches Airbnb: Dec 20 arrival is free to cancel until Dec 19, 3:00 pm', () => {
        expect(at('2026-12-19T22:59:00Z')).toBe(1045); // 2:59 pm
        expect(at('2026-12-19T23:01:00Z')).toBe(825); // 3:01 pm
        expect(policyTimeline({ tier: 'flexible' }, stay, new Date('2026-12-12T12:00:00Z'))).toEqual([
            { when: 'Before Dec 19, 3:00 PM', title: 'Full refund', detail: 'Get back 100% of what you paid.' },
            { when: 'Before Dec 20, 3:00 PM', title: 'Partial refund', detail: 'Get back everything except the first night and its tax.' },
        ]);
    });
    it('arrival morning is still before check-in: only the first night is kept', () => {
        expect(at('2026-12-20T17:00:00Z')).toBe(825); // 9 am
    });
    it('just after check-in keeps tonight, 1 more night and the cleaning fee', () => {
        // Kept 2 × $200 + $150 + $55 tax = $605.
        expect(at('2026-12-20T23:30:00Z')).toBe(440);
        expect(policyTimeline({ tier: 'flexible' }, stay, new Date('2026-12-20T23:30:00Z')).map(s => s.when)).toEqual(['After check-in']);
    });
    it('follows the check-in time set in admin', () => {
        const four = { ...stay, time: '16:00' };
        expect(calculateRefund(paid, four, longAgo, new Date('2026-12-19T23:30:00Z'), { tier: 'flexible' }).tier).toBe('full');
        expect(policyHeadline({ tier: 'flexible' }, four, longAgo)).toBe('Free cancellation before Dec 19, 4:00 PM');
    });
    it('keeps 3 pm across the clock change (Mar 14, 2027)', () => {
        const mar14 = { day: new Date('2027-03-14T00:00:00Z'), time: '15:00' };
        const on = (iso: string) => calculateRefund(paid, mar14, longAgo, new Date(iso), { tier: 'flexible' }).tier;
        expect(on('2027-03-13T22:59:00Z')).toBe('full'); // 2:59 pm PST
        expect(on('2027-03-13T23:01:00Z')).toBe('half');
    });
});
