"use client";

import { BadgeCheck, CalendarCheck, Lock, Phone } from "lucide-react";
import { useProperty } from "@/components/PropertyProvider";
import { trustPoints } from "@/lib/trust";

const ICONS = { payment: Lock, cancellation: CalendarCheck, permit: BadgeCheck };

/** Short, true reasons to feel safe booking, shown beside the booking buttons. */
export function TrustStrip({ checkoutOnline, showCancellation = true, tone = "light", className = "" }: {
    checkoutOnline: boolean;
    /** Off where the policy for the chosen dates is already shown. */
    showCancellation?: boolean;
    tone?: "light" | "dark";
    className?: string;
}) {
    const property = useProperty();
    const points = trustPoints({
        checkoutOnline,
        cancellation: showCancellation ? property.cancellation : null,
        permit: property.permits.strPermit,
    });
    const iconClass = `w-4 h-4 shrink-0 ${tone === "dark" ? "text-brand-gold" : "text-brand-green"}`;

    return (
        <ul className={`flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm ${tone === "dark" ? "text-white" : "text-slate-600"} ${className}`}>
            {points.map(p => {
                const Icon = ICONS[p.kind];
                return (
                    <li key={p.kind} className="inline-flex items-center gap-1.5">
                        <Icon className={iconClass} aria-hidden />
                        {p.text}
                    </li>
                );
            })}
            <li className="inline-flex items-center gap-1.5">
                <Phone className={iconClass} aria-hidden />
                <span>
                    Questions? Call {property.hostName}:{" "}
                    <a href={`tel:${property.phoneE164}`} className="font-semibold underline underline-offset-2 whitespace-nowrap">{property.phone}</a>
                </span>
            </li>
        </ul>
    );
}
