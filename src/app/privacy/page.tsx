import type { Metadata } from 'next';
import Link from 'next/link';
import { BrandHomeLink } from '@/components/BrandHomeLink';
import { getProperty } from '@/lib/property';

/**
 * Plain-language privacy notice. Describes only what this site actually does
 * (checked against the code 2026-12-08): booking details in our database,
 * payments and saved cards at Stripe, emails via Resend, encrypted owner phone alerts via Apple/Google push, cookieless Vercel
 * Web Analytics, and a 30-day `book_src` cookie only after a tracked link, and a 36-minute
 * `checkout_hold` cookie once a guest starts paying.
 * Update it whenever any of that changes. Not legal advice.
 */
const PRIVACY_UPDATED = 'December 8, 2026';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
    const property = await getProperty();
    return {
        title: `Privacy policy | ${property.name}`,
        description: `How ${property.name} collects, uses and protects guest information.`,
        alternates: { canonical: '/privacy' },
    };
}

export default async function PrivacyPage() {
    const p = await getProperty();
    const section = 'mt-8';
    const h2 = 'text-xl font-bold text-slate-900 mb-2';
    const para = 'text-slate-700 leading-relaxed';
    const list = 'mt-2 list-disc pl-6 space-y-1 text-slate-700';

    return (
        <div className="min-h-screen bg-slate-50">
            <div className="bg-white border-b border-slate-200">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4">
                    <BrandHomeLink property={p} />
                </div>
            </div>

            <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
                <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 font-serif mb-2">Privacy policy</h1>
                <p className="text-sm text-slate-500">Last updated {PRIVACY_UPDATED}</p>

                <section className={section}>
                    <h2 className={h2}>What we collect</h2>
                    <p className={para}>When you book or contact {p.name}, we collect:</p>
                    <ul className={list}>
                        <li>Your name, email address and phone number</li>
                        <li>Your stay details: dates, room, number of guests and anything you tell us about your trip</li>
                        <li>Payment details, which go straight to our payment processor, Stripe. We never see or store your full card number.</li>
                    </ul>
                </section>

                <section className={section}>
                    <h2 className={h2}>How we use it</h2>
                    <ul className={list}>
                        <li>To confirm, manage and refund your booking</li>
                        <li>To send booking emails: confirmation, reminders, and a thank-you after your stay</li>
                        <li>To charge the card kept on file for damage or extra charges, as set out in our <Link href="/house-rules" className="underline">house rules</Link></li>
                        <li>To answer your questions</li>
                    </ul>
                    <p className={`${para} mt-2`}>We don’t sell your information or share it for other companies’ marketing.</p>
                </section>

                <section className={section}>
                    <h2 className={h2}>Who helps us run the site</h2>
                    <ul className={list}>
                        <li><strong>Stripe</strong> processes payments and keeps the card on file.</li>
                        <li><strong>Resend</strong> delivers our emails.</li>
                        <li><strong>Apple and Google</strong> carry booking alerts to our phones. The alerts are encrypted, so they can’t read them.</li>
                        <li><strong>Vercel</strong> hosts this website, and <strong>Neon</strong> hosts our booking database.</li>
                    </ul>
                    <p className={`${para} mt-2`}>They handle your information only to provide these services to us.</p>
                </section>

                <section className={section}>
                    <h2 className={h2}>Cookies and analytics</h2>
                    <p className={para}>
                        We use Vercel Web Analytics to count visits to each page. It doesn’t use cookies. If you arrive from one of our ads or
                        tracked links, we set one cookie for 30 days that records which link brought you, so we can tell which ads lead to
                        bookings. When you start a payment, we set one cookie for about 36 minutes so you can go back and change your booking.
                        Signing in to the admin area also uses a cookie, for staff only.
                        The map near the bottom of our homepage comes from Google Maps. It loads when you scroll to it, and Google may set its own cookies then.
                    </p>
                </section>

                <section className={section}>
                    <h2 className={h2}>Emails</h2>
                    <p className={para}>
                        Every email after your stay has an unsubscribe link. Booking emails, like your confirmation, are sent as part of your booking.
                        If you sign up for our newsletter, we keep your email address and use Resend, our email provider, to send it.
                        Every newsletter has an unsubscribe link.
                    </p>
                </section>

                <section className={section}>
                    <h2 className={h2}>Your choices</h2>
                    <p className={para}>
                        You can ask us what information we hold about you, or ask us to correct or delete it. We keep booking and payment
                        records as long as we need them for taxes and accounting.
                    </p>
                </section>

                <section className={section}>
                    <h2 className={h2}>Contact</h2>
                    <p className={para}>
                        {p.hostName}, {p.name}, {p.address.street}, {p.address.locality}, {p.address.region} {p.address.postalCode}.{' '}
                        Email <a href={`mailto:${p.email}`} className="underline">{p.email}</a> or call{' '}
                        <a href={`tel:${p.phoneE164}`} className="underline">{p.phone}</a>.
                    </p>
                </section>
            </main>
        </div>
    );
}
