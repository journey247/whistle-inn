"use client";

import { MapPin } from "lucide-react";
import { useProperty } from "@/components/PropertyProvider";
import { formatAddress } from "@/lib/property-schema";
import { PROPERTY_DEFAULTS } from "@/config/property";

/** Google Maps "place ID" from a Maps search URL, if it has one. */
function placeId(url?: string): string | null {
    if (!url) return null;
    try {
        return new URL(url).searchParams.get("query_place_id");
    } catch {
        return null;
    }
}

/**
 * "Find us" map on the homepage: Google's own embed (no API key), plus
 * one-tap directions in Google Maps and Apple Maps (Nora's guests are often on
 * iPhones). Renders nothing for a property without an embed link.
 *
 * The iframe is lazy, so it costs nothing until a guest scrolls near it.
 */
export function FindUs() {
    const property = useProperty();
    // Map links and the pin live in the property config, like the JSON-LD in app/page.tsx.
    const links = PROPERTY_DEFAULTS.links ?? {};
    const embed = links.googleMapsEmbed;
    if (!embed) return null;

    const address = formatAddress(property.address);
    const place = placeId(links.googleMaps);
    const googleDirections =
        `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${property.name}, ${address}`)}` +
        (place ? `&destination_place_id=${encodeURIComponent(place)}` : "");
    const geo = PROPERTY_DEFAULTS.geo;
    const appleDirections =
        `https://maps.apple.com/?daddr=${encodeURIComponent(address)}&q=${encodeURIComponent(property.name)}` +
        (geo ? `&ll=${geo.latitude},${geo.longitude}` : "");

    return (
        <section id="find-us" aria-labelledby="find-us-title" className="py-16 sm:py-20 bg-white px-4 sm:px-6">
            <div className="max-w-5xl mx-auto">
                <div className="text-center mb-8">
                    <h2 id="find-us-title" className="font-serif text-3xl sm:text-4xl text-slate-900">Find us</h2>
                    <p className="mt-3 text-slate-600 flex items-center justify-center gap-2">
                        <MapPin className="w-4 h-4 text-brand-gold-dark shrink-0" aria-hidden="true" />
                        <span>{address}</span>
                    </p>
                </div>
                <div className="rounded-2xl overflow-hidden shadow-lg border border-slate-200 aspect-[4/3] sm:aspect-[16/9] bg-slate-100">
                    <iframe
                        src={embed}
                        title={`Map showing ${property.name}`}
                        className="w-full h-full border-0"
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                    />
                </div>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <a
                        href={googleDirections}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center min-h-11 px-6 rounded-full bg-slate-900 text-white font-semibold hover:bg-slate-700 transition-colors"
                    >
                        Directions in Google Maps
                    </a>
                    <a
                        href={appleDirections}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center min-h-11 px-6 rounded-full border-2 border-slate-900 text-slate-900 font-semibold hover:bg-slate-100 transition-colors"
                    >
                        Directions in Apple Maps
                    </a>
                </div>
            </div>
        </section>
    );
}
