"use client";

import { useState } from "react";
import { ToastProvider } from "@/components/ui/toast-context";
import { LazyBookingModal, preloadOnIntent } from "@/components/LazyBookingModal";
import { BookingContactBanner } from "@/components/BookingContactBanner";
import type { BookingStatus } from "@/lib/booking-status";

/**
 * Booking button for the room pages.
 *
 * The room pages are server components, but BookingModal is a client component
 * that needs a ToastProvider above it (useToast throws without one). This wraps
 * both so a room page can drop in a working "check availability" button.
 *
 * Passing `roomSlug` opens the modal with that room already selected — the
 * guest can still switch rooms or take the whole house from inside the modal.
 */
export function RoomBookingCta({
    label = "Check availability",
    roomSlug = null,
    bookingStatus = null,
}: {
    label?: string;
    roomSlug?: string | null;
    /** From getBookingStatus() on the server, so the banner is in the HTML. */
    bookingStatus?: BookingStatus | null;
}) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <ToastProvider>
            <div className="mb-4 flex justify-center">
                <BookingContactBanner className="max-w-xl" initial={bookingStatus} />
            </div>
            <button
                {...preloadOnIntent}
                onClick={() => setIsOpen(true)}
                className="inline-flex items-center justify-center bg-brand-gold text-slate-900 font-bold py-4 px-8 rounded-full text-base hover:bg-yellow-400 transition-all transform hover:scale-105 shadow-lg"
            >
                {label}
            </button>
            <LazyBookingModal isOpen={isOpen} onClose={() => setIsOpen(false)} roomSlug={roomSlug} />
        </ToastProvider>
    );
}
