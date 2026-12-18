"use client";

import Image from "next/image";
import { Phone, Star } from "lucide-react";
import { useContent } from "@/components/content/ContentProvider";
import { useProperty } from "@/components/PropertyProvider";
import { readHost, readQuotes, readRating } from "@/lib/trust";

const reviews = (n: number) => `${n} review${n === 1 ? "" : "s"}`;

/** "★ 5.0 on Google · 6 reviews", linked to the listing. Nothing until the owner enters the rating. */
export function GoogleRating({ href, tone = "light", className = "" }: { href?: string; tone?: "light" | "dark"; className?: string }) {
    const { content } = useContent();
    const google = readRating(content, "google");
    if (!google) return null;

    const styles = `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
        tone === "dark" ? "bg-black/50 text-white border border-white/25" : "bg-white text-slate-800 border border-slate-200"
    } ${className}`;
    const body = (
        <>
            <Star className={`w-4 h-4 shrink-0 fill-current ${tone === "dark" ? "text-brand-gold" : "text-brand-gold-dark"}`} aria-hidden />
            <span><strong>{google.rating}</strong> on Google · <span className={href ? "underline underline-offset-2" : ""}>{reviews(google.count)}</span></span>
        </>
    );
    return href
        ? <a href={href} target="_blank" rel="noopener noreferrer" className={styles}>{body}</a>
        : <span className={styles}>{body}</span>;
}

/** Ratings, guest quotes and the host. Each part shows only once the owner has filled it in. */
export function TrustSections({ googleUrl }: { googleUrl?: string }) {
    const { content } = useContent();
    const property = useProperty();
    const google = readRating(content, "google");
    const airbnb = readRating(content, "airbnb");
    const quotes = readQuotes(content);
    const host = readHost(content);
    const hasReviews = Boolean(google || airbnb || quotes.length);

    if (!hasReviews && !host) return null;

    return (
        <div className="bg-stone-50 py-16 sm:py-20 px-4 sm:px-6 space-y-16">
            {hasReviews && (
                <section aria-labelledby="reviews-heading" className="max-w-6xl mx-auto text-center">
                    <h2 id="reviews-heading" className="font-serif text-3xl sm:text-4xl font-bold text-slate-900">What guests say</h2>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                        <GoogleRating href={googleUrl} />
                        {/* Text only: a link would send guests off to book elsewhere. */}
                        {airbnb && (
                            <span className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium bg-white text-slate-800 border border-slate-200">
                                <Star className="w-4 h-4 shrink-0 fill-current text-brand-gold-dark" aria-hidden />
                                <span><strong>{airbnb.rating}</strong> on Airbnb · {reviews(airbnb.count)}</span>
                            </span>
                        )}
                    </div>
                    {quotes.length > 0 && (
                        <ul className="mt-10 flex flex-wrap justify-center gap-6 text-left">
                            {quotes.map((q, i) => (
                                <li key={i} className="w-full max-w-sm">
                                    <figure className="h-full bg-white rounded-xl border border-stone-200 p-6 flex flex-col">
                                        <blockquote className="text-slate-700 leading-relaxed flex-1">“{q.text}”</blockquote>
                                        <figcaption className="mt-4 text-sm text-slate-600">
                                            <span className="font-semibold text-slate-900">{q.name}</span>{q.source && ` · ${q.source}`}
                                        </figcaption>
                                    </figure>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}
            {host && (
                <section aria-labelledby="host-heading" className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center gap-8 text-center sm:text-left">
                    {host.photo && (
                        <Image
                            src={host.photo}
                            alt={`${property.hostName}, host of ${property.name}`}
                            width={192}
                            height={192}
                            className="w-40 h-40 sm:w-48 sm:h-48 rounded-full object-cover shrink-0 shadow-md"
                        />
                    )}
                    <div>
                        <h2 id="host-heading" className="font-serif text-3xl font-bold text-slate-900">Meet {property.hostName}</h2>
                        <p className="mt-3 text-slate-700 leading-relaxed whitespace-pre-line">{host.bio}</p>
                        <a href={`tel:${property.phoneE164}`} className="mt-4 inline-flex items-center gap-2 font-semibold text-slate-900 underline underline-offset-2">
                            <Phone className="w-4 h-4" aria-hidden /> Call {property.hostName}: {property.phone}
                        </a>
                    </div>
                </section>
            )}
        </div>
    );
}
