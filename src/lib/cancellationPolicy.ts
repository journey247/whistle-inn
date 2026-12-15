/**
 * Cancellation policy — the same four standard tiers guests know from Airbnb.
 *
 * Source: Airbnb Help Center article 475, "Cancellation policies for your
 * home" (read 2026-12-07). Every tier also gets Airbnb's 24-hour grace
 * period: a full refund within 24 hours of booking when check-in is at least
 * 7 days away.
 *
 *  Flexible  full refund until 1 day before check-in; after that the host
 *            keeps 1 night (plus nights already stayed).
 *  Flexible (48 hours)  not an Airbnb tier: Flexible with a 2-day window
 *            (owner's choice, 2026-12-07).
 *  Moderate  full refund until 5 days before check-in; after that the host
 *            keeps 1 night plus 50% of the other unspent nights.
 *  Limited   full refund until 14 days before; 50% of nights back from 7–14
 *            days; none under 7 days.
 *  Firm      full refund until 30 days before; 50% of nights back from 7–30
 *            days; none under 7 days.
 *
 * Where Airbnb is silent, these choices apply (memory-bank/decisionLog.md,
 * 2026-12-07):
 *  • The cleaning fee and pool heating are refunded in full when the guest
 *    cancels before check-in — neither has been provided yet. After check-in
 *    they are kept.
 *  • "1 night" is the stay's average nightly rent (after any discount), since
 *    weekday and weekend nights are priced differently.
 *  • Deadlines fall at the property's check-in time, in the property's time
 *    zone, counted in calendar days ("Dec 19, 3:00 PM" for a Dec 20 arrival).
 *  • Tax follows the rent: the guest gets back the tax on whatever rent is
 *    refunded, and the host still remits tax on the rent kept.
 */

import { formatStayDate, propertyInstant } from '@/lib/stay-dates';
import type { CancellationPolicy as Policy, CancellationTier } from '@/lib/property-schema';

/** 'half' is the partial tier, whatever its share — the name is kept for stored data. */
export type RefundTier = 'full' | 'half' | 'none';

export interface RefundResult {
  tier: RefundTier;
  /** Refund amount in dollars (not cents) */
  refundAmount: number;
  /** Human-readable reason shown on the cancellation page */
  reason: string;
  /** Days until check-in (may be negative if already checked in) */
  daysUntilCheckIn: number;
}

/** When the stay starts: the stored stay day plus the property's check-in time ("15:00"). */
export interface CheckIn {
  day: Date;
  time: string;
}

/** What the guest paid, split the way the policy needs it. All in dollars. */
export interface PaidBreakdown {
  /** Everything the guest paid (booking.totalPrice). */
  total: number;
  nights: number;
  cleaningFee: number;
  poolHeatFee: number;
  /** Occupancy + assessment tax, already inside total. */
  tax: number;
  /** The part of total the tax was charged on. */
  taxableAmount: number;
}

interface TierRules {
  label: string;
  /** Free cancellation until this many days before check-in. */
  fullRefundDays: number;
  /** Before check-in, after the free window. */
  late: (sevenDaysOut: boolean) => { keepNights: 'one' | 'oneAndHalf' | 'half' | 'all' };
  /** One line for the owner's picker. */
  ownerHint: string;
  /** How it compares with Airbnb, for guests. */
  airbnbNote: string;
}

const GRACE_HOURS = 24;
const GRACE_MIN_DAYS = 7;

export const TIERS: Record<CancellationTier, TierRules> = {
  flexible: {
    label: 'Flexible',
    fullRefundDays: 1,
    late: () => ({ keepNights: 'one' }),
    ownerHint: 'Full refund until 1 day before check-in. After that, the first night is not refunded.',
    airbnbNote: 'the same terms as Airbnb’s Flexible policy',
  },
  flexible48: {
    label: 'Flexible (48 hours)',
    fullRefundDays: 2,
    late: () => ({ keepNights: 'one' }),
    ownerHint: 'Full refund until 48 hours before check-in. After that, the first night is not refunded.',
    airbnbNote: 'like Airbnb’s Flexible policy, with 48 hours instead of 24',
  },
  moderate: {
    label: 'Moderate',
    fullRefundDays: 5,
    late: () => ({ keepNights: 'oneAndHalf' }),
    ownerHint: 'Full refund until 5 days before check-in. After that, the first night and half of the other nights are not refunded.',
    airbnbNote: 'the same terms as Airbnb’s Moderate policy',
  },
  limited: {
    label: 'Limited',
    fullRefundDays: 14,
    late: (sevenDaysOut) => ({ keepNights: sevenDaysOut ? 'half' : 'all' }),
    ownerHint: 'Full refund until 14 days before check-in. 50% of nights back from 7 to 14 days. No refund of nights under 7 days.',
    airbnbNote: 'the same terms as Airbnb’s Limited policy',
  },
  firm: {
    label: 'Firm',
    fullRefundDays: 30,
    late: (sevenDaysOut) => ({ keepNights: sevenDaysOut ? 'half' : 'all' }),
    ownerHint: 'Full refund until 30 days before check-in. 50% of nights back from 7 to 30 days. No refund of nights under 7 days.',
    airbnbNote: 'the same terms as Airbnb’s Firm policy',
  },
};

export const TIER_ORDER: CancellationTier[] = ['flexible', 'flexible48', 'moderate', 'limited', 'firm'];

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const cents = (n: number) => Math.round(n * 100) / 100;

/** "24 hours" / "48 hours" / "5 days". */
function days(n: number): string {
  if (n <= 2) return `${n * 24} hours`;
  return `${n} days`;
}

/** The stay day `n` days before check-in (negative: after). */
const dayBefore = (checkIn: CheckIn, n: number) => new Date(checkIn.day.getTime() - n * MS_PER_DAY);

/** Check-in time, `n` calendar days before check-in, at the property. */
const deadline = (checkIn: CheckIn, n: number) => propertyInstant(dayBefore(checkIn, n), checkIn.time);

/** Nights the guest has used: each night counts from check-in time on its day. */
function nightsUsed(checkIn: CheckIn, now: Date, nights: number): number {
  let used = 0;
  while (used < nights && now > deadline(checkIn, -used)) used++;
  return used;
}

/**
 * Refund the guest is owed under the property's policy.
 *
 * @param paid              What the guest paid, broken down
 * @param checkIn           Booking check-in day and the property's check-in time
 * @param bookingCreatedAt  When the booking was made (for the 24-hour grace period)
 * @param now               Current time — injectable for testing
 * @param policy            The property's chosen tier
 */
export function calculateRefund(
  paid: PaidBreakdown,
  checkIn: CheckIn,
  bookingCreatedAt: Date,
  now: Date,
  policy: Policy,
): RefundResult {
  const rules = TIERS[policy.tier];
  const daysUntilCheckIn = (deadline(checkIn, 0).getTime() - now.getTime()) / MS_PER_DAY;
  const hoursSinceBooking = (now.getTime() - bookingCreatedAt.getTime()) / (60 * 60 * 1000);
  /** Still at least `n` days before check-in? */
  const by = (n: number) => now <= deadline(checkIn, n);
  const total = cents(paid.total);

  const full = (reason: string): RefundResult => ({ tier: 'full', refundAmount: total, reason, daysUntilCheckIn });

  if (hoursSinceBooking <= GRACE_HOURS && by(GRACE_MIN_DAYS)) {
    return full(`Cancelled within ${GRACE_HOURS} hours of booking — full refund.`);
  }
  if (by(rules.fullRefundDays)) {
    return full(`Cancelled at least ${days(rules.fullRefundDays)} before check-in — full refund.`);
  }

  // ── Split what was paid ────────────────────────────────────────────────
  const nights = Math.max(1, paid.nights);
  const tax = Math.max(0, paid.tax);
  const extras = Math.max(0, paid.cleaningFee) + Math.max(0, paid.poolHeatFee);
  const rent = Math.max(0, total - tax - extras);
  const perNight = rent / nights;
  const checkedIn = now >= deadline(checkIn, 0);

  // ── Nights kept by the host ────────────────────────────────────────────
  const used = checkedIn ? nightsUsed(checkIn, now, nights) : 0;
  const unspent = nights - used;
  let keptNights: number;
  switch (rules.late(by(7)).keepNights) {
    case 'one':
      keptNights = used + Math.min(1, unspent);
      break;
    case 'oneAndHalf': {
      const extra = Math.min(1, unspent);
      keptNights = used + extra + (unspent - extra) * 0.5;
      break;
    }
    case 'half':
      keptNights = checkedIn ? nights : nights * 0.5;
      break;
    case 'all':
      keptNights = nights;
      break;
  }
  // Limited and Firm give nothing back once the stay has started.
  if (checkedIn && (policy.tier === 'limited' || policy.tier === 'firm')) keptNights = nights;

  const keptRent = Math.min(rent, perNight * keptNights);
  const keptExtras = checkedIn ? extras : 0;

  // Tax follows the taxable money kept. Rent is always taxable; after
  // check-in the taxable share of the cleaning fee / pool heating is kept too.
  let keptTax = 0;
  if (tax > 0 && paid.taxableAmount > 0) {
    const taxableExtras = Math.max(0, paid.taxableAmount - rent);
    const taxableKept = Math.min(paid.taxableAmount, keptRent + (checkedIn ? taxableExtras : 0));
    keptTax = tax * (taxableKept / paid.taxableAmount);
  }

  const refundAmount = Math.max(0, Math.min(total, cents(total - keptRent - keptExtras - keptTax)));
  const tier: RefundTier = refundAmount <= 0 ? 'none' : refundAmount >= total ? 'full' : 'half';

  return { tier, refundAmount, reason: lateReason(policy.tier, checkedIn, by(7)), daysUntilCheckIn };
}

function lateReason(tier: CancellationTier, checkedIn: boolean, sevenDaysOut: boolean): string {
  const rules = TIERS[tier];
  const name = `${rules.label} policy`;
  if (checkedIn) {
    if (tier === 'limited' || tier === 'firm') return `Cancelled after check-in — no refund under the ${name}.`;
    return tier === 'flexible' || tier === 'flexible48'
      ? `Cancelled after check-in — nights stayed plus 1 more night are not refunded (${name}).`
      : `Cancelled after check-in — nights stayed, 1 more night and 50% of the remaining nights are not refunded (${name}).`;
  }
  const within = `Cancelled less than ${days(rules.fullRefundDays)} before check-in`;
  switch (tier) {
    case 'flexible':
    case 'flexible48':
      return `${within} — the first night is not refunded; everything else is (${name}).`;
    case 'moderate':
      return `${within} — the first night and 50% of the other nights are not refunded; cleaning fee and tax on refunded nights are (${name}).`;
    default:
      return sevenDaysOut
        ? `${within} — 50% of the nightly rate is refunded, plus the cleaning fee (${name}).`
        : `Cancelled less than 7 days before check-in — nights are not refunded; the cleaning fee is (${name}).`;
  }
}

/** One timeline step, Airbnb style. */
export interface PolicyStep {
  /** e.g. "Before Dec 10, 3:00 PM" or "5+ days before check-in" */
  when: string;
  /** e.g. "Full refund" */
  title: string;
  detail: string;
}

/** "Dec 19, 3:00 PM": check-in time, `n` days before check-in, on the property's clock. */
function deadlineLabel(checkIn: CheckIn, n: number): string {
  const [h, m] = checkIn.time.split(':').map(Number);
  const time = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return `${formatStayDate(dayBefore(checkIn, n), 'short')}, ${time}`;
}

/**
 * The policy as a timeline. With a check-in date each step says when it ends
 * ("Before Dec 19, 3:00 PM"), as on Airbnb's checkout page, and steps that have
 * already ended by `now` are left out. Without one the steps speak in days
 * ("5+ days before check-in").
 */
export function policyTimeline(policy: Policy, checkIn?: CheckIn, now: Date = new Date()): PolicyStep[] {
  const full = TIERS[policy.tier].fullRefundDays;
  const strict = policy.tier === 'limited' || policy.tier === 'firm';

  // Each step with the days before check-in at which it ends.
  const steps: { ends: number; undated: string; title: string; detail: string }[] = [
    {
      ends: full,
      undated: full <= 2 ? `${full * 24}+ hours before check-in` : `${full}+ days before check-in`,
      title: 'Full refund',
      detail: 'Get back 100% of what you paid.',
    },
  ];
  const late = `Less than ${days(full)} before check-in`;
  if (strict) {
    steps.push(
      { ends: 7, undated: late, title: 'Partial refund', detail: 'Get back 50% of the nightly rate, plus the cleaning fee.' },
      { ends: 0, undated: 'Less than 7 days before check-in', title: 'No refund of nights', detail: 'The cleaning fee is still refunded if you cancel before check-in.' },
    );
  } else {
    steps.push({
      ends: 0,
      undated: late,
      title: 'Partial refund',
      detail: policy.tier === 'moderate'
        ? 'Get back 50% of every night after the first one, plus the cleaning fee and tax on refunded nights.'
        : 'Get back everything except the first night and its tax.',
    });
  }
  if (!checkIn) return steps.map(({ undated, title, detail }) => ({ when: undated, title, detail }));

  const open = steps.filter(s => now < deadline(checkIn, s.ends));
  if (open.length > 0) {
    return open.map(({ ends, title, detail }) => ({ when: `Before ${deadlineLabel(checkIn, ends)}`, title, detail }));
  }
  return [{
    when: 'After check-in',
    title: strict ? 'No refund' : 'Partial refund',
    detail: strict
      ? 'The stay has started, so nothing is refunded.'
      : policy.tier === 'moderate'
        ? 'Nights stayed, 1 more night, half of the remaining nights and the cleaning fee are not refunded.'
        : 'Nights stayed, 1 more night and the cleaning fee are not refunded.',
  }];
}

/** "Free cancellation before Dec 19, 3:00 PM", or in hours/days when there is no date. */
export function policyHeadline(policy: Policy, checkIn?: CheckIn, now: Date = new Date()): string {
  const full = TIERS[policy.tier].fullRefundDays;
  if (!checkIn) return `Free cancellation until ${days(full)} before check-in`;
  if (now < deadline(checkIn, full)) return `Free cancellation before ${deadlineLabel(checkIn, full)}`;
  const strict = policy.tier === 'limited' || policy.tier === 'firm';
  const partialEnds = strict ? 7 : 0;
  if (!strict || now < deadline(checkIn, partialEnds)) {
    return `Partial refund if cancelled before ${deadlineLabel(checkIn, partialEnds)}`;
  }
  return 'Nights are non-refundable · Cleaning fee refunded if cancelled before check-in';
}

/** The grace-period line every tier carries. */
export const GRACE_SENTENCE =
  `Cancel within ${GRACE_HOURS} hours of booking for a full refund, if check-in is at least ${GRACE_MIN_DAYS} days away.`;

/** One sentence for confirmation emails. */
export function policySentence(p: Policy): string {
  const r = TIERS[p.tier];
  const rest = (() => {
    switch (p.tier) {
      case 'flexible':
      case 'flexible48':
        return 'After that, the first night is not refunded.';
      case 'moderate':
        return 'After that, the first night and 50% of the other nights are not refunded; the cleaning fee is.';
      default:
        return `From then until 7 days before, 50% of the nightly rate is refunded; after that, nights are not refunded. The cleaning fee is refunded any time before check-in.`;
    }
  })();
  return `${r.label} cancellation policy: full refund if cancelled at least ${days(r.fullRefundDays)} before check-in. ${rest} ${GRACE_SENTENCE}`;
}

/** How long before check-in cancelling is free: "24 hours", "5 days". */
export function freeCancellationWindow(policy: Policy): string {
  return days(TIERS[policy.tier].fullRefundDays);
}

/** Number of nights between two stay dates. */
export function nightsBetween(start: Date, end: Date): number {
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / MS_PER_DAY));
}

/**
 * The policy block for confirmation emails, with real dates. No guest input,
 * so nothing to escape; siteUrl comes from the code config.
 */
export function policyEmailBlock(policy: Policy, checkIn: CheckIn, siteUrl: string, now: Date = new Date()): string {
  const rows = policyTimeline(policy, checkIn, now)
    .map(s => `<li style="margin:0 0 6px 0;"><strong>${s.when}:</strong> ${s.title}. ${s.detail}</li>`)
    .join('');
  return `<div style="max-width:600px;margin:0 auto;padding:20px 30px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#334155;font-size:14px;line-height:1.5;">` +
    `<h3 style="margin:0 0 8px 0;font-size:16px;color:#1e293b;">Cancellation policy (${TIERS[policy.tier].label})</h3>` +
    `<ul style="margin:0 0 8px 0;padding-left:20px;">${rows}</ul>` +
    `<p style="margin:0 0 8px 0;">${GRACE_SENTENCE} Times are local to the property.</p>` +
    `<p style="margin:0;"><a href="${siteUrl}/cancellation-policy" style="color:#b8860b;">Read the full cancellation policy</a></p>` +
    `</div>`;
}
