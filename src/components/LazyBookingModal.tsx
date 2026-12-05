"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { BookingModal as BookingModalType } from "@/components/BookingModal";

/**
 * The booking window (calendar, pricing, Stripe hook-up) is the biggest piece
 * of JavaScript on the page, and most visitors never open it. Its code is only
 * downloaded the first time a booking button is hovered, focused or pressed.
 */

const load = () => import("@/components/BookingModal").then(m => m.BookingModal);

const BookingModal = dynamic(load, {
    ssr: false,
    // Shown only if the guest clicks before the code has arrived.
    loading: () => (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" role="status" aria-label="Loading booking form">
            <Loader2 className="w-8 h-8 animate-spin text-white" aria-hidden />
        </div>
    ),
});

/** Start downloading the booking window early, e.g. when a button is hovered. */
export function preloadBookingModal() {
    void load().catch(() => { /* retried when the window opens */ });
}

/** Spread on a booking button so the code starts downloading before the click. */
export const preloadOnIntent = {
    onPointerEnter: preloadBookingModal,
    onFocus: preloadBookingModal,
    onTouchStart: preloadBookingModal,
};

export function LazyBookingModal(props: React.ComponentProps<typeof BookingModalType>) {
    const [opened, setOpened] = useState(props.isOpen);
    // Once opened, stay mounted so the closing animation and the guest's
    // half-filled form survive.
    if (props.isOpen && !opened) setOpened(true);
    return opened ? <BookingModal {...props} /> : null;
}
