# Decision Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-12-01 | Direct checkout: Stripe page closes at 31 min, date hold lasts 36 min; a payment after a lapsed hold is re-checked and auto-refunded in full if the dates were sold | Stripe's default 24 h page outlived the 30 min hold and allowed double-booking |
| 2026-12-01 | Admin photo uploads go browser -> Vercel Blob directly (signed token from /api/admin/upload/blob) | Vercel functions cap request bodies at ~4.5 MB; uploads allow 10 MB |
| 2026-12-01 | Guest cancel claims the booking atomically before refunding; a failed refund alerts the owner instead of telling the guest it was sent | Prevented double refunds and false refund confirmations |
| 2026-12-02 | Stripe.js loads when the booking window opens; built-in AVIF photos are served from WebP copies (`photoSrc`) | Stripe.js cost ~270 KB on every page view but feeds Radar, so it is deferred, not removed; Vercel does not resize AVIF sources |
