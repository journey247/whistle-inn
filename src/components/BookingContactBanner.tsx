"use client";

import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { toBookingStatus, type BookingStatus } from "@/lib/booking-status";

/**
 * Tells guests to call before they press a booking button, while online
 * checkout is paused. Without it they only found out at the last step of the
 * booking form.
 *
 * Reads the same public settings as the booking modal, so it disappears the
 * moment checkout goes live and always shows the booking contact the owner
 * set in the admin panel.
 *
 * Server pages pass `initial` so the banner is in the HTML from the start;
 * appearing after load pushed the hero text down (layout shift). The browser
 * still re-checks, because cached pages can be a minute or more old. Without
 * `initial` it renders nothing until the settings load, and nothing if they
 * fail to — a missing banner is better than a wrong one.
 */

type Status = BookingStatus;

// One request per page, however many buttons the page has.
let pending: Promise<Status | null> | null = null;

function loadStatus(): Promise<Status | null> {
    pending ??= fetch("/api/settings/public")
        .then(r => (r.ok ? r.json() : null))
        .then(s => (s ? toBookingStatus(s) : null))
        .catch(() => null);
    return pending;
}

export function BookingContactBanner({ tone = "light", className = "", initial = null }: { tone?: "light" | "dark"; className?: string; initial?: Status | null }) {
    const [status, setStatus] = useState<Status | null>(initial);

    useEffect(() => {
        let live = true;
        // Keep the server's answer if the re-check fails.
        loadStatus().then(s => { if (live && s) setStatus(s); });
        return () => { live = false; };
    }, []);

    if (!status?.paused || !status.phone) return null;

    const styles = tone === "dark"
        ? "bg-black/55 border-white/25 text-white backdrop-blur-md"
        : "bg-amber-50 border-amber-200 text-slate-800";

    return (
        <p role="status" className={`inline-flex items-start sm:items-center gap-2 text-left text-sm sm:text-base rounded-2xl border px-4 py-3 ${styles} ${className}`}>
            <Phone className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${tone === "dark" ? "text-brand-gold" : "text-amber-600"}`} aria-hidden />
            <span>
                Online booking is paused. To reserve, call {status.name} at{" "}
                <a href={`tel:${status.phone.replace(/[^\d+]/g, "")}`} className="font-semibold underline underline-offset-2 whitespace-nowrap">
                    {status.phone}
                </a>
                {" "}— or send a request and {status.name} will get back to you.
            </span>
        </p>
    );
}
