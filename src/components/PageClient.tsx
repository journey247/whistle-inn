"use client";

import { ContentProvider } from "@/components/content/ContentProvider";
import { ToastProvider } from "@/components/ui/toast-context";
import HomeContent from "@/components/HomeContent";
import type { BookingStatus } from "@/lib/booking-status";

interface PageClientProps {
    content: Record<string, string>;
    bookingStatus: BookingStatus;
    /** The Google listing, where guests can read the reviews themselves. */
    googleUrl?: string;
}

export default function PageClient({ content, bookingStatus, googleUrl }: PageClientProps) {
    return (
        <ToastProvider>
            <ContentProvider initialContent={content}>
                <HomeContent bookingStatus={bookingStatus} googleUrl={googleUrl} />
            </ContentProvider>
        </ToastProvider>
    );
}
