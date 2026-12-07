# Decision Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-12-01 | Direct checkout: Stripe page closes at 31 min, date hold lasts 36 min; a payment after a lapsed hold is re-checked and auto-refunded in full if the dates were sold | Stripe's default 24 h page outlived the 30 min hold and allowed double-booking |
| 2026-12-01 | Admin photo uploads go browser -> Vercel Blob directly (signed token from /api/admin/upload/blob) | Vercel functions cap request bodies at ~4.5 MB; uploads allow 10 MB |
| 2026-12-01 | Guest cancel claims the booking atomically before refunding; a failed refund alerts the owner instead of telling the guest it was sent | Prevented double refunds and false refund confirmations |
| 2026-12-02 | Stripe.js loads when the booking window opens; built-in AVIF photos are served from WebP copies (`photoSrc`) | Stripe.js cost ~270 KB on every page view but feeds Radar, so it is deferred, not removed; Vercel does not resize AVIF sources |
| 2026-12-05 | Image output stays WebP only; AVIF output not enabled | Project is on Vercel Hobby (5K transformations/month, new images 402 when over); a second format doubles cached variants. Revisit if the plan changes |
| 2026-12-05 | Paused-booking banner is rendered on the server (still re-checked in the browser); the booking window code loads on first hover/tap of a booking button | Banner arriving late shifted the hero; the booking window was the largest script on pages where most visitors never open it |
| 2026-12-07 | Gold buttons use dark slate text; gold text on light backgrounds uses `brand-gold-dark` (#8B6914) | White on #DAA520 is 2.2:1 and gold text on white 2.2:1, below WCAG AA 4.5:1. Bright gold kept for backgrounds and on dark sections (8:1) |
| 2026-12-07 | Canonical link moved from the root layout to the home page | The root layout made every page without its own canonical (gallery) claim to be a copy of the home page |
| 2026-12-07 | Room link IDs (slugs) moved to match the names the owner gave the rooms: Brakeman = breakmans-suite, Tree House = tree-house-room, Starlit = starlit-sky-room. Room rows kept their ids (prices, bookings, rates stay put); share images and default photos moved with them | Rooms were renamed in the admin, so /rooms/tree-house-room showed the Brakeman suite. Old links stay valid and now open the room their name says |
| 2026-12-07 | Calendar blocks belong to the feed that imported them (`ExternalBooking.feedId`); a sync only replaces its own feed's rows | Two feeds with the same source label ("Airbnb") wiped each other's blocks, and hand-added blocks with that label were deleted too |
| 2026-12-07 | No pricing cache: rates, coupons and rooms are read fresh for every quote | The 5-minute cache lived per serverless instance, so a deleted coupon or old room price could still be quoted after the owner changed it |
| 2026-12-07 | Quote total = sum of the cent-rounded Stripe lines | Refunds are computed from the stored total; a 12.5% coupon left the stored total 1 cent off what Stripe charged |
| 2026-12-07 | Admin setup endpoint only works while no admin exists | A leaked setup key could otherwise create a new admin login at any time |
