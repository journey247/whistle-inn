"use client";

import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { preloadOnIntent } from "@/components/LazyBookingModal";
import { useProperty } from "@/components/PropertyProvider";
import { formatDollars, type FromPrice } from "@/lib/from-price";
import { useBookingStatus } from "@/lib/use-booking-status";
import type { BookingStatus } from "@/lib/booking-status";

/** What the bar says about price, e.g. { label: "Rooms from", price }. */
export type BarPrice = { label: string; price: FromPrice | null };

/** Mark a page's own booking buttons with this; the bar steps aside while one is on screen. */
export const bookingButtonProps = { "data-booking-button": "" };

/** True once none of the page's own booking buttons can be seen. */
function useBookingButtonsOffScreen(): boolean {
    const [offScreen, setOffScreen] = useState(false);

    useEffect(() => {
        const onScreen = new Set<Element>();
        const observer = new IntersectionObserver(entries => {
            for (const e of entries) {
                if (e.isIntersecting) onScreen.add(e.target);
                else onScreen.delete(e.target);
            }
            setOffScreen(onScreen.size === 0);
            // A button sitting where the bar goes is covered, so it doesn't count.
        }, { rootMargin: "0px 0px -96px 0px" });
        document.querySelectorAll("[data-booking-button]").forEach(el => observer.observe(el));
        return () => observer.disconnect();
    }, []);

    return offScreen;
}

/**
 * Booking button that stays at the bottom of the screen on phones. The pages
 * are long (the home page is about 15 phone screens), and the only other
 * booking buttons are at the very top and the very bottom.
 *
 * globals.css keeps the end of the page clear of it.
 */
export function PhoneBookingBar({ onBook, price, callFirst = false, bookingStatus = null }: {
    onBook: () => void;
    price?: BarPrice;
    /** For guests who need a bed tonight: offer the phone call next to the calendar. */
    callFirst?: boolean;
    bookingStatus?: BookingStatus | null;
}) {
    const property = useProperty();
    const status = useBookingStatus(bookingStatus);
    const shown = useBookingButtonsOffScreen();

    const paused = Boolean(status?.paused);
    const name = status?.name || property.hostName;
    const tel = (status?.phone || property.phoneE164).replace(/[^\d+]/g, "");
    const button = "inline-flex items-center justify-center gap-2 rounded-full font-bold text-sm px-4 min-h-[48px] whitespace-nowrap";
    const gold = "bg-brand-gold text-slate-900";
    const callLink = (look: string) => (
        <a href={`tel:${tel}`} className={`${button} ${look}`}>
            <Phone className="w-4 h-4" aria-hidden /> Call {name}
        </a>
    );

    return (
        <div
            data-phone-bar
            role="region"
            aria-label="Book your stay"
            className={`sm:hidden print:hidden fixed inset-x-0 bottom-0 z-40 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(0,0,0,0.12)] transition-[transform,visibility] duration-200 ${shown ? "visible translate-y-0" : "invisible translate-y-full"}`}
        >
            <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {paused ? (
                    <>
                        <p className="text-sm text-slate-700">Online booking is paused</p>
                        {callLink(gold)}
                    </>
                ) : (
                    <>
                        {callFirst ? callLink("flex-1 bg-brand-green text-white") : price?.price && (
                            <p className="min-w-0 text-left leading-tight text-slate-900">
                                <span className="block text-sm font-bold">{price.label} {formatDollars(price.price.amount)}</span>
                                <span className="block text-xs text-slate-600">{price.price.terms}</span>
                            </p>
                        )}
                        <button
                            type="button"
                            {...preloadOnIntent}
                            onClick={onBook}
                            className={`${button} ${gold} ${callFirst || !price?.price ? "flex-1" : "shrink-0"}`}
                        >
                            Check availability
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
