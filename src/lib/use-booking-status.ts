"use client";

import { useEffect, useState } from "react";
import { toBookingStatus, type BookingStatus } from "@/lib/booking-status";

// One request per page, however many buttons the page has.
let pending: Promise<BookingStatus | null> | null = null;

function loadStatus(): Promise<BookingStatus | null> {
    pending ??= fetch("/api/settings/public")
        .then(r => (r.ok ? r.json() : null))
        .then(s => (s ? toBookingStatus(s) : null))
        .catch(() => null);
    return pending;
}

/**
 * Whether online booking is paused, and who to call. Starts from the server's
 * answer and re-checks in the browser, because cached pages can be old.
 */
export function useBookingStatus(initial: BookingStatus | null): BookingStatus | null {
    const [status, setStatus] = useState(initial);

    useEffect(() => {
        let live = true;
        // Keep the server's answer if the re-check fails.
        loadStatus().then(s => { if (live && s) setStatus(s); });
        return () => { live = false; };
    }, []);

    return status;
}
