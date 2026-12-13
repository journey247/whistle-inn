# "Stay 7 nights, pay for 5" — design and plan

**Why:** fill the calendar with long whole-house stays. A single-room booking closes the whole house, so rooms never get the deal.
**Approved:** 2026-12-13, in chat. 5-night stays pay full price.

## The rule
- Whole house only. Nights 6, 7, 13 and 14 are free (4 at most). Each free night takes off that night's own rent.
- So a longer stay never costs less than a shorter one.
- A stay that includes any blackout night pays full price for every night.
- Rent only. Cleaning, pool heating and tax rules are unchanged; tax is charged on the reduced rent, as with coupons.
- No stacking. The guest gets whichever saves more; on a tie the free nights win, so the coupon is not used up.
- Off until Nora turns it on.

## Approaches considered
1. **Free nights by position (picked).** No code to type and no price cliffs.
2. "5–10 nights: 2 free, 10–20: 4 free". 5 nights would cost less than 4, and 10 less than 9.
3. Coupon code. Already possible, but guests must know the code and it can't follow nightly prices.

## Where it lives (no migration)
- Settings are ContentBlocks: `free_nights_enabled` ("true" = on), `free_nights_blackouts` (JSON list of `{start,end}` nights, both included). Bad values are refused on save; on read they turn the deal off.
- `src/lib/free-nights.ts`: the rule, with no database access, shared by the quote, emails, admin and pages.
- A booking got the deal when it is whole-house, has a discount and has no coupon.

## Tasks
- [x] 1. Rule + settings + tests (`free-nights.ts`, `setting-values.ts`)
- [x] 2. Quote (`pricing-server.ts`): `freeNights`, `extraFreeNights`, `couponBeaten` + tests
- [x] 3. Booking window: price line, "add N more nights free" button, coupon message
- [x] 4. Stripe page text, confirmation and approval emails
- [x] 5. Admin card: switch + blackout dates
- [x] 6. Homepage, group and ski guides, FAQ (shown only while on); social post drafts
- [x] 7. Walk through as guest and as Nora (375 px wide, dev database)

## Known limit
A guest who books 7 nights and leaves early is refunded by average nightly rent, so a few nights can cost them a little less than booking only those nights.
