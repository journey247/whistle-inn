"use client";

import { ContentProvider } from "@/components/content/ContentProvider";
import { ToastProvider } from "@/components/ui/toast-context";
import HomeContent from "@/components/HomeContent";
import type { BookingStatus } from "@/lib/booking-status";
import type { FromPrices } from "@/lib/from-price";

interface PageClientProps {
    content: Record<string, string>;
    bookingStatus: BookingStatus;
    fromPrices: FromPrices;
    /** The Google listing, where guests can read the reviews themselves. */
    googleUrl?: string;
}

export default function PageClient({ content, bookingStatus, fromPrices, googleUrl }: PageClientProps) {
    return (
        <ToastProvider>
            <ContentProvider initialContent={content}>
                <HomeContent bookingStatus={bookingStatus} fromPrices={fromPrices} googleUrl={googleUrl} />
            </ContentProvider>
        </ToastProvider>
    );
}
