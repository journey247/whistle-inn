# Trust signals: design (approved 2026-12-13)

**Why:** guests should feel safe booking direct. The inn is rated 5.0 on Google and Airbnb, and the site showed neither.

**Approaches**
- Customer accounts: rejected. Extra step before paying, passwords to protect, guests book once or twice.
- Newsletter and promos: later. Brings past guests back; does not build trust with strangers.
- **Picked: show the proof we already have.** Live rating from Google's API was passed over: it needs a billed key.

**What guests see**
1. Homepage top: Google rating and count, linking to the Google listing.
2. Trust strip under both homepage Book buttons and in the booking window: secure payment by Stripe, free cancellation window, permit number, call the host.
3. Reviews section: Google rating (linked), Airbnb rating (text only, so guests don't leave to book there), up to 3 quotes.
4. "Meet Nora": photo, short bio, phone.

**Rules**
- Nothing made up. Ratings, quotes and bio live in Admin → Website; whatever is blank is not shown. No numbers in code: Google went from 7 reviews to 6 within a week.
- Quotes are real and used with the guest's OK.
- "Secure payment by Stripe" shows only while online checkout is on. Cancellation wording comes from the live policy; in the booking window it gives way to the dated policy box once dates are picked.
- No rating in structured data: Google disallows self-published ratings for lodging businesses (from memory, not rechecked).

**Not included:** accounts, newsletter sending, automatic review import.
