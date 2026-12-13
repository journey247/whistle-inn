"use client";

import { useState, useEffect, useEffectEvent, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { isStay, stayDayToPickerDate, stayNights, toStayDay } from "@/lib/stay-dates";

import { bookedNightsInStay, describeNights, firstBookedNightAfter, pickStayDay, shortDay } from "@/lib/stay-picker";

import { DayPicker, DateRange, labelDayButton } from "react-day-picker";
import "react-day-picker/dist/style.css";
import { loadStripe } from "@stripe/stripe-js/pure";
import { X, Calendar, Loader2, Users, Info, Tag, User, Home, BedDouble, Phone, Wrench } from "lucide-react";
import { addDays, format } from "date-fns";
import { useToast } from "@/components/ui/toast-context";
import { useProperty } from '@/components/PropertyProvider';
import { FREE_NIGHTS_HEADLINE, freeNightsLabel } from '@/lib/free-nights';
import { CancellationPolicyDialog } from '@/components/CancellationPolicyDialog';
import { policyHeadline } from '@/lib/cancellationPolicy';
import { useModalA11y } from "@/lib/use-modal-a11y";

/** The picked check-in day as a UTC-midnight Date, the way stay dates are stored. */
const stayDayDate = (d: Date) => new Date(`${toStayDay(d)}T00:00:00Z`);

// Payment happens on Stripe's own page, so Stripe.js is only here for Radar's
// fraud signals. "pure" keeps it off the page until this is called.
let stripeRequested = false;
function loadFraudSignals() {
    const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    if (stripeRequested || !key) return;
    stripeRequested = true;
    loadStripe(key).catch(() => {
        // Blocked or offline: checkout still works without it.
        stripeRequested = false;
    });
}

interface BookingModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    /**
     * Preselect a single room (used by the room pages). The guest can still
     * switch to another room or to the whole house from inside the modal.
     */
    roomSlug?: string | null;
}

interface BookableRoom {
    slug: string;
    name: string;
    beds: string;
    weekdayPrice: number;
    weekendPrice: number;
    maxGuests: number;
}

interface Quote {
    total: number;
    roomName: string | null;
    accommodationTotal: number;
    cleaningFee: number;
    poolHeatDays: number;
    poolHeatFee: number;
    poolHeat?: {
        available: boolean;
        maxDays: number;
        firstDayPrice: number;
        extraDayPrice: number;
    };
    discountAmount: number;
    freeNights: number;
    extraFreeNights: number;
    couponBeaten: boolean;
    nights: number;
    error?: string;
    currency: string;
    tax?: {
        totRate: number;
        totAmount: number;
        assessmentRate: number;
        assessmentLabel: string;
        assessmentAmount: number;
        totalTax: number;
        exempt: boolean;
    };
}

/** Whole dollars stay whole ($1,950); tax brings in cents ($2,106.00). */
function money(n: number): string {
    return Number.isInteger(n)
        ? n.toLocaleString('en-US')
        : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function BookingModal({ isOpen, onClose, title = "Book Your Stay", roomSlug = null }: BookingModalProps) {
    const property = useProperty();
    const { addToast } = useToast();
    const dialogRef = useModalA11y(isOpen, onClose);
    const [range, setRange] = useState<DateRange | undefined>();
    // Booked nights in the way of the check-out the guest just tried to pick.
    const [blockedNights, setBlockedNights] = useState<Date[]>([]);
    const [loading, setLoading] = useState(false);
    const [bookedDates, setBookedDates] = useState<Date[]>([]);
    const [loadingAvailability, setLoadingAvailability] = useState(true);
    const [guestCount, setGuestCount] = useState(2);
    const [guestName, setGuestName] = useState("");
    const [guestEmail, setGuestEmail] = useState("");
    const [agreedToRules, setAgreedToRules] = useState(false);
    const hasHouseRules = Boolean(property.houseRules?.trim());
    const [guestInfoError, setGuestInfoError] = useState("");
    // Booking constraints come from /api/settings/public; these are only the
    // fallbacks used before that request resolves (or if it fails).
    const [maxGuests, setMaxGuests] = useState(14);
    const [minimumNights, setMinimumNights] = useState(3);
    const [roomMinimumNights, setRoomMinimumNights] = useState(2);
    // Online payment can be paused by the owner. While it is, the guest's
    // details are saved as a request and they are asked to call instead.
    // Starts paused to match the server, which treats a missing setting as off.
    const [onlineCheckoutEnabled, setOnlineCheckoutEnabled] = useState(false);
    const [contact, setContact] = useState({ name: property.hostName, phone: property.phone });
    const [requestSent, setRequestSent] = useState(false);
    // Whole-house nightly rates; hidden until /api/settings/public answers.
    const [wholeHouseRates, setWholeHouseRates] = useState<{ weekday: number; weekend: number } | null>(null);

    const [freeNightsDeal, setFreeNightsDeal] = useState(false);

    // Which product the guest is buying: a room slug, or null for the whole house.
    const [selectedRoom, setSelectedRoom] = useState<string | null>(roomSlug);
    const [rooms, setRooms] = useState<BookableRoom[]>([]);

    // The selected room's own record, or null when booking the whole house.
    const activeRoom = selectedRoom ? rooms.find(r => r.slug === selectedRoom) ?? null : null;
    // A room sleeps far fewer people than the property's 14 — cap by the room
    // when one is selected, otherwise by the property-wide limit.
    const effectiveMaxGuests = activeRoom ? activeRoom.maxGuests : maxGuests;

    // Pricing State
    const [quote, setQuote] = useState<Quote | null>(null);
    const [quoteLoading, setQuoteLoading] = useState(false);
    const [couponCode, setCouponCode] = useState("");
    const [couponError, setCouponError] = useState("");
    const [appliedCoupon, setAppliedCoupon] = useState("");
    // Days of pool heating the guest wants (0 = none). Priced by the server.
    const [poolHeatDays, setPoolHeatDays] = useState(0);
    // Only the latest quote request may update the summary: replies can arrive
    // out of order when dates, room or coupon change quickly.
    const quoteRequestId = useRef(0);
    const keepPoolHeat = useRef(false);

    const fetchAvailability = async () => {
        try {
            setLoadingAvailability(true);
            const url = selectedRoom
                ? `/api/availability?room=${encodeURIComponent(selectedRoom)}`
                : '/api/availability';
            const response = await fetch(url);
            const bookings = await response.json();

            // Each booked night (check-in day up to, not including, check-out),
            // counted in UTC days and turned into the local dates the picker uses.
            const blockedDates: Date[] = [];
            bookings.forEach((booking: any) => {
                for (const night of stayNights(booking.startDate, booking.endDate)) {
                    blockedDates.push(stayDayToPickerDate(night));
                }
            });

            setBookedDates(blockedDates);
        } catch (error) {
            console.error('Failed to fetch availability:', error);
        } finally {
            setLoadingAvailability(false);
        }
    };

    // Previously this hit /api/admin/content, which requires an admin token, so
    // guests always 401'd and silently fell back to a hardcoded 3-night minimum.
    const fetchBookingSettings = async () => {
        try {
            const response = await fetch('/api/settings/public');
            if (response.ok) {
                const settings = await response.json();
                if (settings.minimumNights) setMinimumNights(settings.minimumNights);
                if (settings.maxGuests) setMaxGuests(settings.maxGuests);
                if (settings.roomMinimumNights) setRoomMinimumNights(settings.roomMinimumNights);
                const rates = settings.wholeHouseRates;
                if (rates && Number.isFinite(rates.weekday) && Number.isFinite(rates.weekend)) setWholeHouseRates(rates);
                setFreeNightsDeal(settings.freeNightsDeal === true);
                setOnlineCheckoutEnabled(settings.onlineCheckoutEnabled === true);
                if (settings.contactPhone) {
                    setContact({ name: settings.contactName || property.hostName, phone: settings.contactPhone });
                }
            }
        } catch (error) {
            console.error('Failed to fetch booking settings:', error);
            // Keep defaults
        }
    };

    const fetchRooms = async () => {
        try {
            const response = await fetch('/api/rooms');
            if (response.ok) setRooms(await response.json());
        } catch (error) {
            console.error('Failed to fetch rooms:', error);
            // Non-fatal: the modal falls back to whole-house booking only.
        }
    };

    const fetchQuote = async (codeToApply?: string, heatDays: number = poolHeatDays) => {
        if (!range?.from || !range?.to || !isStay(range.from, range.to)) return;

        const requestId = ++quoteRequestId.current;
        setQuoteLoading(true);
        setCouponError("");

        try {
            const response = await fetch('/api/quote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    startDate: toStayDay(range.from),
                    endDate: toStayDay(range.to),
                    couponCode: codeToApply,
                    roomSlug: selectedRoom,
                    poolHeatDays: heatDays,
                })
            });

            const data = await response.json();
            if (requestId !== quoteRequestId.current) return; // superseded

            if (!response.ok) {
                if (codeToApply) {
                    setCouponError(data.error || "Invalid coupon");
                    // Refetch without coupon to restore base price
                    if (data.error === "Invalid or expired coupon") {
                        fetchQuote(undefined, heatDays);
                        return;
                    }
                }
                setQuote({ ...data, error: data.error });
            } else {
                setQuote(data);
                // A coupon the free nights beat is not used, so don't send it on.
                if (codeToApply) setAppliedCoupon(data.couponBeaten ? "" : codeToApply);
            }
        } catch (error) {
            console.error(error);
        } finally {
            if (requestId === quoteRequestId.current) setQuoteLoading(false);
        }
    };

    // Effect Events: the effects below decide WHEN to load; these always run
    // with the latest dates, room and pool-heat choice.
    const loadOnOpen = useEffectEvent(() => {
        loadFraudSignals();
        fetchBookingSettings();
        fetchRooms();
    });
    const loadAvailability = useEffectEvent(() => { fetchAvailability(); });
    const loadQuoteForNewDates = useEffectEvent(() => {
        // New dates may be shorter than the heated days picked before; adding
        // free nights only makes the stay longer, so that choice is kept.
        const heatDays = keepPoolHeat.current ? poolHeatDays : 0;
        keepPoolHeat.current = false;
        setPoolHeatDays(heatDays);
        fetchQuote(undefined, heatDays);
    });

    // Fetch settings and the room list when the modal opens
    useEffect(() => {
        if (isOpen) {
            setRequestSent(false);
            loadOnOpen();
        }
    }, [isOpen]);

    // Reopening from a room page should land on that room, not on whatever
    // the guest happened to pick the last time the modal was open.
    useEffect(() => {
        if (isOpen) setSelectedRoom(roomSlug);
    }, [isOpen, roomSlug]);

    // Availability is per room: the whole house needs every room free, while a
    // single room only cares about its own bookings and any whole-house one.
    useEffect(() => {
        setBlockedNights([]);
        if (isOpen) loadAvailability();
    }, [isOpen, selectedRoom]);

    // Switching to a smaller room must not leave a party of eight selected.
    useEffect(() => {
        setGuestCount(current => Math.min(current, effectiveMaxGuests));
    }, [effectiveMaxGuests]);

    // Update quote when dates or the selected room change (resetting coupon)
    useEffect(() => {
        if (isStay(range?.from, range?.to)) {
            setAppliedCoupon(""); // Reset coupon on date change
            setCouponCode("");
            loadQuoteForNewDates();
        } else {
            // No stay picked yet: nothing to price, and a reply still on its
            // way for the previous dates must not bring their price back.
            quoteRequestId.current++;
            setQuoteLoading(false);
            setQuote(null);
        }
    }, [range?.from, range?.to, selectedRoom]);

    const handlePoolHeatChange = (days: number) => {
        setPoolHeatDays(days);
        fetchQuote(appliedCoupon || undefined, days);
    };

    /** Price of heating the pool for `days` days, using the owner's current prices. */
    const poolHeatPrice = (days: number) => {
        const p = quote?.poolHeat;
        if (!p || days <= 0) return 0;
        return p.firstDayPrice + p.extraDayPrice * (days - 1);
    };

    const handleApplyCoupon = () => {
        if (!couponCode.trim()) return;
        fetchQuote(couponCode.trim());
    };

    const handleCheckout = async () => {
        if (!range?.from || !range?.to) return;

        // Check for conflicts on frontend first
        if (hasDateConflict) {
            addToast(`Already booked: ${describeNights(conflictNights)}. Please pick different dates.`, "error");
            return;
        }

        // Validate guest info
        const trimmedName = guestName.trim();
        const trimmedEmail = guestEmail.trim().toLowerCase();

        if (!trimmedName) {
            setGuestInfoError("Please enter your full name.");
            return;
        }
        if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            setGuestInfoError("Please enter a valid email address.");
            return;
        }

        if (hasHouseRules && !agreedToRules) {
            setGuestInfoError("Please read and agree to the house rules.");
            return;
        }

        setGuestInfoError("");
        setLoading(true);

        try {
            const response = await fetch('/api/checkout_sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    startDate: toStayDay(range.from),
                    endDate: toStayDay(range.to),
                    guestCount,
                    guestName: trimmedName,
                    guestEmail: trimmedEmail,
                    couponCode: appliedCoupon || undefined,
                    roomSlug: selectedRoom,
                    poolHeatDays,
                    agreedToHouseRules: hasHouseRules ? agreedToRules : undefined,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                if (response.status === 409) {
                    // Dates are booked - refresh availability and show error
                    await fetchAvailability();
                    addToast("Someone just booked those dates. The calendar has been updated — please choose again.", "error");
                    return;
                }
                throw new Error(data.error || 'Checkout failed');
            }

            // Checkout is paused: the request was saved for the owner to
            // approve, and the guest is shown who to call.
            if (data.requested) {
                if (data.contactPhone) {
                    setContact({ name: data.contactName || property.hostName, phone: data.contactPhone });
                }
                setRequestSent(true);
                return;
            }

            if (!data.url) throw new Error("Something went wrong starting checkout. Please try again.");
            window.location.assign(data.url);
        } catch (err: any) {
            console.error(err);
            addToast(err?.message || "Something went wrong starting checkout. Please try again.", "error");
        } finally {
            setLoading(false);
        }
    };

    const handlePickDay = (day: Date) => {
        const pick = pickStayDay(range, day, bookedDates);
        setRange(pick.range);
        setBlockedNights(pick.blockedNights);
    };
    const clearDates = () => {
        setRange(undefined);
        setBlockedNights([]);
    };

    // A finished stay can clash too, after switching to a room with other bookings.
    const conflictNights = bookedNightsInStay(range, bookedDates);
    const hasDateConflict = conflictNights.length > 0;
    const nightsInTheWay = hasDateConflict ? conflictNights : blockedNights;
    // With only a check-in picked, the first booked night can still be the check-out day.
    const lastCheckout = range?.from && !range.to ? firstBookedNightAfter(range.from, bookedDates) : undefined;
    const isLastCheckout = (d: Date) => d.getTime() === lastCheckout?.getTime();
    const isPickedCheckout = (d: Date) => d.getTime() === range?.to?.getTime();
    const numNights = quote?.nights || 0;
    // Free nights the guest could still add, up to the next booked night.
    const addableFreeNights = (() => {
        if (!quote || quoteLoading || !range?.to || hasDateConflict) return 0;
        let n = 0;
        while (n < quote.extraFreeNights && !bookedDates.some(d => toStayDay(d) === toStayDay(addDays(range.to!, n)))) n++;
        return n;
    })();
    const addFreeNights = () => {
        if (!range?.from || !range.to) return;
        keepPoolHeat.current = true;
        setRange({ from: range.from, to: addDays(range.to, addableFreeNights) });
    };
    // A single room has its own capacity and its own, shorter minimum stay.
    const effectiveMinimumNights = selectedRoom ? roomMinimumNights : minimumNights;
    const meetsMinimum = numNights >= effectiveMinimumNights;

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
                    />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        transition={{ type: "spring", duration: 0.5 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
                    >
                        <div
                            ref={dialogRef}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="booking-modal-title"
                            tabIndex={-1}
                            className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-5xl lg:max-w-6xl max-h-[calc(100vh-3rem)] overflow-hidden flex flex-col focus:outline-none"
                        >
                            {/* Header */}
                            <div className="p-4 sm:p-5 border-b border-gray-200 flex justify-between items-center bg-white backdrop-blur sticky top-0 z-10 rounded-t-2xl sm:rounded-t-3xl shadow-sm shrink-0">
                                <div>
                                    <h2 id="booking-modal-title" className="font-serif text-lg sm:text-xl md:text-2xl font-bold text-slate-900">{title}</h2>
                                    <p className="text-xs sm:text-sm text-slate-600 font-medium">Select dates and guests</p>
                                </div>
                                <button
                                    onClick={onClose}
                                    className="p-2 hover:bg-gray-200 rounded-full transition-colors active:scale-95 touch-manipulation min-h-[44px] min-w-[44px] flex items-center justify-center"
                                    aria-label="Close booking window"
                                >
                                    <X className="w-5 h-5 text-gray-500" aria-hidden />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto">
                                {requestSent ? (
                                    <div className="flex items-center justify-center p-6 sm:p-12" role="status" aria-live="polite">
                                        <div className="max-w-md text-center">
                                            <div className="w-16 h-16 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto mb-5">
                                                <Wrench className="w-8 h-8 text-brand-gold-dark" />
                                            </div>
                                            <h3 className="font-serif text-2xl font-bold text-slate-900 mb-3">Online booking is down for maintenance</h3>
                                            <p className="text-slate-600 mb-6">
                                                To book a room, please call {contact.name}, who can confirm your dates and get you set up.
                                            </p>
                                            <a
                                                href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                                                className="inline-flex items-center justify-center gap-2 bg-brand-gold hover:bg-yellow-600 text-slate-900 font-bold py-4 px-8 rounded-xl text-lg transition-colors min-h-[44px]"
                                            >
                                                <Phone className="w-5 h-5" />
                                                {contact.phone}
                                            </a>
                                            {range?.from && range?.to && (
                                                <p className="text-sm text-slate-500 mt-6">
                                                    We've saved your request for {format(range.from, 'MMM d')} – {format(range.to, 'MMM d')}, so {contact.name} will already have your details when you call. Your card has not been charged, and your dates aren't held until the booking is approved.
                                                </p>
                                            )}
                                            <button
                                                onClick={onClose}
                                                className="mt-6 text-sm font-semibold text-slate-600 hover:text-slate-900 underline min-h-[44px]"
                                            >
                                                Close
                                            </button>
                                        </div>
                                    </div>
                                ) : loadingAvailability ? (
                                    <div className="flex items-center justify-center p-12 sm:p-20">
                                        <div className="text-center">
                                            <Loader2 className="w-10 h-10 animate-spin text-brand-gold-dark mx-auto mb-4" />
                                            <p className="text-slate-600 font-medium">Checking availability...</p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="md:grid md:grid-cols-7 lg:grid-cols-5">
                                        {/* Left Side: Calendar & Guests */}
                                        <div className="md:col-span-4 lg:col-span-3 p-4 sm:p-5 border-b md:border-b-0 md:border-r border-gray-100">
                                            {/* What is being booked. Hidden when no rooms are
                                                configured, which leaves the original whole-house flow. */}
                                            {rooms.length > 0 && (
                                                <div className="mb-4 sm:mb-6">
                                                    <h3 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                                                        <BedDouble className="w-4 h-4" /> What would you like to book?
                                                    </h3>
                                                    <div className="space-y-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedRoom(null)}
                                                            aria-pressed={selectedRoom === null}
                                                            className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                                                                selectedRoom === null
                                                                    ? "border-brand-gold bg-amber-50 ring-2 ring-brand-gold/30"
                                                                    : "border-gray-200 bg-white hover:bg-gray-50"
                                                            }`}
                                                        >
                                                            <Home className="w-4 h-4 text-slate-500 shrink-0" />
                                                            <span className="flex-1 min-w-0">
                                                                <span className="block font-medium text-slate-900 text-sm">The whole house</span>
                                                                <span className="block text-xs text-slate-500">Every room, up to {maxGuests} guests</span>
                                                                {wholeHouseRates && wholeHouseRates.weekend !== wholeHouseRates.weekday && (
                                                                    <span className="block text-xs text-slate-500">${wholeHouseRates.weekend} Fri, Sat &amp; Sun nights</span>
                                                                )}
                                                                {freeNightsDeal && (
                                                                    <span className="block text-xs font-semibold text-green-700">{FREE_NIGHTS_HEADLINE}</span>
                                                                )}
                                                            </span>
                                                            {wholeHouseRates && (
                                                                <span className="text-right shrink-0">
                                                                    <span className="block font-bold text-slate-900 text-sm">${wholeHouseRates.weekday}</span>
                                                                    <span className="block text-[10px] text-slate-500 uppercase tracking-wide">per night</span>
                                                                </span>
                                                            )}
                                                        </button>

                                                        {rooms.map(room => (
                                                            <button
                                                                key={room.slug}
                                                                type="button"
                                                                onClick={() => setSelectedRoom(room.slug)}
                                                                aria-pressed={selectedRoom === room.slug}
                                                                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                                                                    selectedRoom === room.slug
                                                                        ? "border-brand-gold bg-amber-50 ring-2 ring-brand-gold/30"
                                                                        : "border-gray-200 bg-white hover:bg-gray-50"
                                                                }`}
                                                            >
                                                                <BedDouble className="w-4 h-4 text-slate-500 shrink-0" />
                                                                <span className="flex-1 min-w-0">
                                                                    <span className="block font-medium text-slate-900 text-sm truncate">{room.name}</span>
                                                                    <span className="block text-xs text-slate-500 truncate">{room.beds} · sleeps {room.maxGuests}</span>
                                                                </span>
                                                                <span className="text-right shrink-0">
                                                                    <span className="block font-bold text-slate-900 text-sm">${room.weekdayPrice}</span>
                                                                    <span className="block text-[10px] text-slate-500 uppercase tracking-wide">per night</span>
                                                                </span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                            <div className="mb-4 sm:mb-6">
                                                <h3 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3 sm:mb-4 flex items-center gap-2">
                                                    <Calendar className="w-4 h-4" /> Select Dates
                                                </h3>

                                                <div className="flex justify-center bg-white rounded-xl border border-gray-100 shadow-sm p-3 sm:p-4">
                                                    <DayPicker
                                                        mode="range"
                                                        className="booking-calendar"
                                                        selected={range}
                                                        // pickStayDay decides the stay: the library would
                                                        // happily select straight across booked nights.
                                                        onSelect={(_range, day) => handlePickDay(day)}
                                                        disabled={[
                                                            { before: new Date() },
                                                            ...bookedDates.filter(d => !isLastCheckout(d))
                                                        ]}
                                                        // The calendar reloads on a room change: reopen on the stay.
                                                        defaultMonth={range?.from}
                                                        numberOfMonths={1}
                                                        modifiers={{
                                                            booked: bookedDates.filter(d => !isPickedCheckout(d)),
                                                            inTheWay: nightsInTheWay,
                                                        }}
                                                        modifiersClassNames={{ booked: "booked-night", inTheWay: "booked-night-in-the-way" }}
                                                        labels={{
                                                            labelDayButton: (date, modifiers, options, dateLib) => {
                                                                const label = labelDayButton(date, modifiers, options, dateLib);
                                                                if (!modifiers.booked) return label;
                                                                return isLastCheckout(date) ? `${label}, night booked, check-out only` : `${label}, booked`;
                                                            },
                                                        }}
                                                    />
                                                </div>

                                                {/* Legend */}
                                                <div className="flex items-center gap-4 mt-3 text-xs text-slate-600 px-2">
                                                    <div className="flex items-center gap-1.5">
                                                        <div className="w-4 h-4 rounded bg-red-100 border border-red-300 text-red-800 text-[10px] leading-[14px] text-center line-through">1</div>
                                                        <span>Booked</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <div className="w-4 h-4 rounded bg-brand-gold"></div>
                                                        <span>Your stay</span>
                                                    </div>
                                                    {range?.from && (
                                                        <button type="button" onClick={clearDates} className="ml-auto min-h-[44px] px-2 font-semibold underline text-slate-900">
                                                            Clear dates
                                                        </button>
                                                    )}
                                                </div>

                                                {/* Always present, so a screen reader announces the warning when it fills. */}
                                                <div role="alert">
                                                    {nightsInTheWay.length > 0 && (
                                                        <div className="mt-2 p-3 bg-red-50 border-2 border-red-300 rounded-lg flex items-start gap-2">
                                                            <Info className="w-5 h-5 text-red-700 mt-0.5 shrink-0" />
                                                            <div className="text-sm text-red-900">
                                                                <p className="font-bold">
                                                                    {activeRoom ? activeRoom.name : "The whole house"} is already booked for {describeNights(nightsInTheWay)}.
                                                                </p>
                                                                <p className="mt-1">
                                                                    A stay can’t include a booked night.{" "}
                                                                    {lastCheckout && range?.from
                                                                        ? `From ${shortDay(range.from)} you can stay until ${shortDay(lastCheckout)}. For later dates, tap “Clear dates” and start again.`
                                                                        : "Please pick different dates."}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                                {nightsInTheWay.length === 0 && lastCheckout && range?.from && (
                                                    <p className="mt-2 px-2 text-sm text-slate-700">
                                                        Check-in {shortDay(range.from)}. Latest check-out is <strong>{shortDay(lastCheckout)}</strong>, because that night is booked.
                                                    </p>
                                                )}
                                            </div>

                                            <div className="mb-2">
                                                <h3 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3 sm:mb-4 flex items-center gap-2">
                                                    <Users className="w-4 h-4" /> Guests
                                                </h3>
                                                <div className="flex items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-200">
                                                    <div>
                                                        <span className="block font-medium text-slate-900">Total Guests</span>
                                                        <span className="text-xs text-slate-500">Including children</span>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <button
                                                            onClick={() => setGuestCount(Math.max(1, guestCount - 1))}
                                                            className="w-8 h-8 rounded-full bg-white border border-gray-300 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-all text-slate-600 font-bold"
                                                            disabled={guestCount <= 1}
                                                        >-</button>
                                                        <span className="font-serif text-xl w-6 text-center">{guestCount}</span>
                                                        <button
                                                            onClick={() => setGuestCount(Math.min(effectiveMaxGuests, guestCount + 1))}
                                                            className="w-8 h-8 rounded-full bg-white border border-gray-300 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-all text-slate-600 font-bold"
                                                            disabled={guestCount >= effectiveMaxGuests}
                                                        >+</button>
                                                    </div>
                                                </div>
                                                {/* Guest Info Inputs */}
                                                <div className="mt-4">
                                                    <h4 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                                                        <User className="w-4 h-4" /> Guest Information
                                                    </h4>
                                                    <div className="space-y-3">
                                                        <div>
                                                            <label htmlFor="guestName" className="block text-sm font-semibold text-slate-700 mb-2">Full Name <span className="text-red-500">*</span></label>
                                                            <div className="relative">
                                                                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                                <input
                                                                    id="guestName"
                                                                    type="text"
                                                                    value={guestName}
                                                                    onChange={(e) => setGuestName(e.target.value)}
                                                                    placeholder="Jane Smith"
                                                                    autoComplete="name"
                                                                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl text-slate-900 placeholder-slate-400 focus:border-brand-gold focus:ring-2 focus:ring-brand-gold/20 outline-none"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <label htmlFor="guestEmail" className="block text-sm font-semibold text-slate-700 mb-2">Email <span className="text-red-500">*</span></label>
                                                            <input
                                                                id="guestEmail"
                                                                type="email"
                                                                value={guestEmail}
                                                                onChange={(e) => setGuestEmail(e.target.value)}
                                                                placeholder="you@email.com"
                                                                autoComplete="email"
                                                                className="w-full pr-4 py-3 border border-gray-300 rounded-xl text-slate-900 placeholder-slate-400 focus:border-brand-gold focus:ring-2 focus:ring-brand-gold/20 outline-none"
                                                            />
                                                        </div>
                                                        {guestInfoError && <p className="text-red-500 text-xs">{guestInfoError}</p>}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Right Side: Summary & Action */}
                                        <div className="md:col-span-3 lg:col-span-2 bg-slate-50/50 p-4 sm:p-5 flex flex-col justify-between">
                                            <div>
                                                <h3 className="font-serif font-bold text-base sm:text-lg md:text-xl mb-4 sm:mb-6 text-slate-900 border-b pb-2">Reservation Summary</h3>

                                                {range?.from && range?.to && !hasDateConflict && quote && !quote.error ? (
                                                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
                                                        <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm mb-4">
                                                            <span className="text-slate-500 block text-xs mb-0.5 font-medium">Booking</span>
                                                            <span className="font-bold text-slate-900 text-sm">{quote.roomName ?? "The whole house"}</span>
                                                        </div>

                                                        <div className="grid grid-cols-2 gap-4 text-sm mb-6">
                                                            <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                                                                <span className="text-slate-500 block text-xs mb-1 font-medium">Check-in</span>
                                                                <span className="font-bold text-slate-900 text-base">{format(range.from, 'MMM dd')}</span>
                                                            </div>
                                                            <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                                                                <span className="text-slate-500 block text-xs mb-1 font-medium">Check-out</span>
                                                                <span className="font-bold text-slate-900 text-base">{format(range.to, 'MMM dd')}</span>
                                                            </div>
                                                        </div>

                                                        {/* Price Breakdown */}
                                                        <div className="space-y-3 text-sm">
                                                            {quoteLoading ? (
                                                                <div className="py-4 flex justify-center text-slate-500">
                                                                    <Loader2 className="w-5 h-5 animate-spin" />
                                                                </div>
                                                            ) : quote?.error ? (
                                                                <div className="py-4 text-center text-red-600 bg-red-50 p-3 rounded-lg">
                                                                    <p className="text-sm font-medium">{quote.error}</p>
                                                                </div>
                                                            ) : quote ? (
                                                                <>
                                                                    <div className="flex justify-between items-center text-slate-700">
                                                                        <span className="font-medium">{quote.roomName ?? "Whole house"} ({quote.nights} nights)</span>
                                                                        <span className="font-semibold">${quote.accommodationTotal.toLocaleString()}</span>
                                                                    </div>

                                                                    {/* Single rooms have cleaning built into the nightly rate. */}
                                                                    {quote.cleaningFee > 0 && (
                                                                        <div className="flex justify-between items-start text-slate-700">
                                                                            <span className="flex items-center gap-1 font-medium">Cleaning Fee <Info className="w-3 h-3 text-slate-400" /></span>
                                                                            <span className="font-semibold">${quote.cleaningFee}</span>
                                                                        </div>
                                                                    )}

                                                                    {quote.poolHeatFee > 0 && (
                                                                        <div className="flex justify-between items-center text-slate-700">
                                                                            <span className="font-medium">Pool heating ({quote.poolHeatDays} day{quote.poolHeatDays !== 1 ? "s" : ""})</span>
                                                                            <span className="font-semibold">${money(quote.poolHeatFee)}</span>
                                                                        </div>
                                                                    )}

                                                                    {quote.discountAmount > 0 && (
                                                                        <div className="flex justify-between items-center text-green-700 bg-green-50 p-2 rounded">
                                                                            <span className="font-medium flex items-center gap-1"><Tag className="w-3 h-3" /> {quote.freeNights > 0 ? freeNightsLabel(quote.freeNights) : `Discount (${appliedCoupon})`}</span>
                                                                            <span className="font-semibold">-${quote.discountAmount.toLocaleString()}</span>
                                                                        </div>
                                                                    )}

                                                                    {quote.tax && quote.tax.totAmount > 0 && (
                                                                        <div className="flex justify-between items-center text-slate-700">
                                                                            <span className="font-medium">Occupancy tax ({quote.tax.totRate}%)</span>
                                                                            <span className="font-semibold">${money(quote.tax.totAmount)}</span>
                                                                        </div>
                                                                    )}

                                                                    {quote.tax && quote.tax.assessmentAmount > 0 && (
                                                                        <div className="flex justify-between items-center text-slate-700">
                                                                            <span className="font-medium">{quote.tax.assessmentLabel} ({quote.tax.assessmentRate}%)</span>
                                                                            <span className="font-semibold">${money(quote.tax.assessmentAmount)}</span>
                                                                        </div>
                                                                    )}
                                                                </>
                                                            ) : null}
                                                        </div>

                                                        {addableFreeNights > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={addFreeNights}
                                                                className="w-full min-h-[44px] rounded-lg border-2 border-green-700 bg-green-50 px-3 py-2 text-left text-sm text-green-900 hover:bg-green-100"
                                                            >
                                                                <span className="block font-bold">
                                                                    Add {addableFreeNights} more night{addableFreeNights !== 1 ? "s" : ""} free
                                                                </span>
                                                                <span className="block">
                                                                    Stay until {shortDay(addDays(range.to, addableFreeNights))} for the same price.
                                                                </span>
                                                            </button>
                                                        )}

                                                        {/* Pool heating add-on */}
                                                        {quote.poolHeat?.available && (
                                                            <div className="mt-4 pt-4 border-t border-slate-200">
                                                                <label htmlFor="pool-heat-days" className="text-xs font-semibold uppercase text-slate-500 block mb-1">Heated pool</label>
                                                                <p className="text-xs text-slate-600 mb-2">
                                                                    We can heat the pool to 100°F: ${money(quote.poolHeat.firstDayPrice)} for the first day, ${money(quote.poolHeat.extraDayPrice)} for each extra day.
                                                                </p>
                                                                <select
                                                                    id="pool-heat-days"
                                                                    value={poolHeatDays}
                                                                    onChange={(e) => handlePoolHeatChange(Number(e.target.value))}
                                                                    disabled={quoteLoading}
                                                                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none disabled:opacity-50"
                                                                >
                                                                    <option value={0}>No pool heating</option>
                                                                    {Array.from({ length: quote.poolHeat.maxDays }, (_, i) => i + 1).map(d => (
                                                                        <option key={d} value={d}>
                                                                            Heat for {d} day{d !== 1 ? "s" : ""} — ${money(poolHeatPrice(d))}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        )}

                                                        {/* Coupon Input */}
                                                        <div className="mt-4 pt-4 border-t border-slate-200">
                                                            <label className="text-xs font-semibold uppercase text-slate-500 block mb-2">Promo Code</label>
                                                            <div className="flex gap-2">
                                                                <input
                                                                    type="text"
                                                                    value={couponCode}
                                                                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                                                                    placeholder="Enter code"
                                                                    className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-2 uppercase focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none"
                                                                />
                                                                <button
                                                                    onClick={handleApplyCoupon}
                                                                    disabled={!couponCode || quoteLoading}
                                                                    className="bg-slate-800 text-white text-xs font-bold px-4 rounded-lg hover:bg-slate-700 disabled:opacity-50"
                                                                >
                                                                    Apply
                                                                </button>
                                                            </div>
                                                            {quote.couponBeaten && (
                                                                <p role="status" className="text-green-800 text-xs mt-1">
                                                                    Your free nights already save you as much or more, so we kept those. Your code wasn’t used.
                                                                </p>
                                                            )}
                                                            {couponError && <p className="text-red-500 text-xs mt-1">{couponError}</p>}
                                                        </div>

                                                        <div className="border-t border-slate-300 mt-4 pt-4">
                                                            <div className="flex justify-between items-end">
                                                                <span className="font-serif font-bold text-xl text-slate-900">Total</span>
                                                                <div className="text-right">
                                                                    <span className="block font-bold text-2xl text-brand-gold-dark">${money(quote.total)}</span>
                                                                    <span className="text-xs text-slate-600 block font-medium">
                                                                        {quote.tax?.totalTax ? "Includes occupancy tax & fees" : quote.tax?.exempt ? "Includes fees · long stays are tax-exempt" : "Includes fees"}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="text-center py-10 opacity-60">
                                                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-200">
                                                            <Calendar className="w-8 h-8 text-slate-300" />
                                                        </div>
                                                        <p className="text-slate-500 text-sm">Select check-in and check-out dates to see the price breakdown.</p>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Cancellation policy — shown before the guest pays, as on Airbnb */}
                                            {range?.from && range?.to && meetsMinimum && (
                                                <section aria-labelledby="booking-cancellation-heading" className="mt-6 p-4 bg-white border border-slate-200 rounded-xl">
                                                    <h3 id="booking-cancellation-heading" className="font-serif font-bold text-slate-900">Cancellation policy</h3>
                                                    <p className="text-sm text-slate-700 mt-1">
                                                        {policyHeadline(property.cancellation, { day: stayDayDate(range.from), time: property.checkinTime })}
                                                    </p>
                                                    <CancellationPolicyDialog
                                                        policy={property.cancellation}
                                                        checkIn={{ day: stayDayDate(range.from), time: property.checkinTime }}
                                                    />
                                                </section>
                                            )}

                                            {/* Action Buttons */}
                                            <div className="mt-6 space-y-3">
                                                {range?.from && range?.to && numNights > 0 && !meetsMinimum && (
                                                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 animate-pulse">
                                                        <Info className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                                                        <p className="text-xs sm:text-sm text-amber-800 font-medium">
                                                            Minimum {effectiveMinimumNights} nights required for this stay.
                                                        </p>
                                                    </div>
                                                )}

                                                {!onlineCheckoutEnabled && (
                                                    <div className="p-3 bg-slate-100 border border-slate-200 rounded-lg flex items-start gap-2">
                                                        <Phone className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                                                        <p className="text-xs sm:text-sm text-slate-700">
                                                            Online payment is paused for maintenance. Send your request and call {contact.name} at{" "}
                                                            <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="font-semibold underline">{contact.phone}</a>{" "}
                                                            to book.
                                                        </p>
                                                    </div>
                                                )}

                                                {hasHouseRules && (
                                                    <label className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-lg cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            checked={agreedToRules}
                                                            onChange={e => setAgreedToRules(e.target.checked)}
                                                            className="mt-0.5 h-5 w-5 shrink-0 accent-brand-gold"
                                                        />
                                                        <span className="text-sm text-slate-700">
                                                            I agree to the{" "}
                                                            <a href="/house-rules" target="_blank" rel="noopener" className="font-semibold underline text-slate-900">
                                                                house rules
                                                            </a>
                                                            , including that my card may be charged for damage or missing items.
                                                        </span>
                                                    </label>
                                                )}

                                                <button
                                                    onClick={handleCheckout}
                                                    disabled={loading || !range?.from || !range?.to || !meetsMinimum || hasDateConflict || !!quote?.error || !guestName.trim() || !guestEmail.trim() || (hasHouseRules && !agreedToRules)}
                                                    className="w-full bg-brand-gold hover:bg-yellow-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-slate-900 py-4 px-6 rounded-xl font-bold text-base transition-all transform active:scale-95 shadow-lg shadow-brand-gold/30 hover:shadow-xl hover:shadow-brand-gold/40 flex items-center justify-center gap-2"
                                                >
                                                    {loading ? (
                                                        <>
                                                            <Loader2 className="w-5 h-5 animate-spin" />
                                                            Processing...
                                                        </>
                                                    ) : (
                                                        <>
                                                            {onlineCheckoutEnabled ? "Reserve with Stripe" : "Request to Book"}
                                                        </>
                                                    )}
                                                </button>

                                                {range?.from && range?.to && meetsMinimum && (!guestName.trim() || !guestEmail.trim()) && (
                                                    <p className="text-center text-xs text-amber-600 font-medium">
                                                        ↑ Please fill in your name and email to continue
                                                    </p>
                                                )}
                                                {range?.from && range?.to && meetsMinimum && guestName.trim() && guestEmail.trim() && hasHouseRules && !agreedToRules && (
                                                    <p className="text-center text-xs text-amber-800 font-medium">
                                                        ↑ Tick the box to agree to the house rules
                                                    </p>
                                                )}
                                                {range?.from && (!range.to || range.to.getTime() === range.from.getTime()) && (
                                                    <p className="text-center text-xs text-amber-800 font-medium" role="status">
                                                        ↑ Now pick your check-out date on the calendar
                                                    </p>
                                                )}
                                                {!range?.from && (
                                                    <p className="text-center text-xs text-slate-500 font-medium">
                                                        {onlineCheckoutEnabled
                                                            ? "You won't be charged until you pay on the secure Stripe page"
                                                            : "Nothing is charged now — Nora confirms your request first"}
                                                    </p>
                                                )}
                                                {property.permits.strPermit && (
                                                    <p className="text-center text-xs text-slate-400">
                                                        Short-term rental permit {property.permits.strPermit}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}