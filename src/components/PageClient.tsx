"use client";

import { ContentProvider } from "@/components/content/ContentProvider";
import { ToastProvider } from "@/components/ui/toast-context";
import HomeContent from "@/components/HomeContent";
import type { BookingStatus } from "@/lib/booking-status";

interface PageClientProps {
    content: Record<string, string>;
    bookingStatus: BookingStatus;
}

export default function PageClient({ content, bookingStatus }: PageClientProps) {
    return (
        <ToastProvider>
            <ContentProvider initialContent={content}>
                <HomeContent bookingStatus={bookingStatus} />
            </ContentProvider>
        </ToastProvider>
    );
}
