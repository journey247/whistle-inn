# Trust signals: plan

**Spec:** ../specs/2026-12-13-trust-signals-design.md. No database migration, no new packages.

1. `src/lib/trust.ts` + test: `readRating(content, 'google' | 'airbnb')`, `readQuotes(content)`, `readHost(content)`, `trustPoints(...)`. Bad or blank admin values give null/empty, never broken text.
2. `src/components/TrustStrip.tsx`, `src/components/TrustSections.tsx`; wire into `HomeContent` (listing link passed from `page.tsx`) and `BookingModal`.
3. Admin → Website: "Reviews" and "Meet the Host" fields, blank by default (seed route + `WebsiteEditor` sections).
4. Check: unit tests, typecheck, lint, build, browser at phone and desktop width with fields blank and filled.

**Review focus:** rating typed as "5 stars" or "7"; count blank; quote without a name; photo link from a host the site can't load; checkout paused.
