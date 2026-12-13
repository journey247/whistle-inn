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
}

export default function PageClient({ content, bookingStatus, fromPrices }: PageClientProps) {
    return (
        <ToastProvider>
            <ContentProvider initialContent={content}>
                <HomeContent bookingStatus={bookingStatus} fromPrices={fromPrices} />
            </ContentProvider>
        </ToastProvider>
    );
}
