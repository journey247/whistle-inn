"use client";

import { FREE_NIGHTS_HEADLINE, parseFreeNightsSettings } from '@/lib/free-nights';
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bed, Users, Bath, WifiOff, Tv, Coffee, Waves, ArrowRight, Mountain, Snowflake, Fish, Gem, Edit2 } from "lucide-react";
import { motion, useScroll, useTransform, useInView } from "framer-motion";
import clsx from "clsx";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { LazyBookingModal, preloadOnIntent } from "@/components/LazyBookingModal";
import { HeroImageSlider, useHeroSlider } from "@/components/HeroImageSlider";
import { useContent } from "@/components/content/ContentProvider";
import { useProperty } from "@/components/PropertyProvider";
import { BookingContactBanner } from "@/components/BookingContactBanner";
import { PhoneBookingBar, bookingButtonProps } from "@/components/PhoneBookingBar";
import { FromPriceLine } from "@/components/FromPriceLine";
import { GoogleRating, TrustSections } from "@/components/TrustSections";
import { TrustStrip } from "@/components/TrustStrip";
import { AmenityList } from "@/components/AmenityList";
import { FindUs } from "@/components/FindUs";
import { formatAddress } from "@/lib/property-schema";
import { GUIDES } from "@/content/guides";
import type { BookingStatus } from "@/lib/booking-status";
import type { FromPrices } from "@/lib/from-price";
import { tileSrc } from "@/lib/photos";

// Helper to render editable content
const EditableText = ({ id, fallback, className = "" }: { id: string, fallback: string, className?: string }) => {
    const { content, isEditMode, updateContent, isAdmin } = useContent();
    // Use fallback if content[id] is undefined or empty string, but allow empty string if intended? 
    // Usually fallback is better for initial state.
    const text = content[id] !== undefined ? content[id] : fallback;

    if (isEditMode && isAdmin) {
        return (
            <span
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) => updateContent(id, e.currentTarget.textContent || "")}
                className={`outline-dashed outline-2 outline-brand-gold bg-yellow-50/50 p-1 rounded cursor-text ${className}`}
                onClick={(e) => e.stopPropagation()} // Prevent click from triggering parent elements
            >
                {text}
            </span>
        );
    }
    return <span className={className}>{text}</span>;
};

// Admin Toggle Button
const AdminControls = () => {
    const { isAdmin, isEditMode, toggleEditMode } = useContent();
    // Only show if we confirm admin status (client side check usually via local token or context)
    // The verifyAdmin in API protects writes, but here we just hide UI.
    // Ideally we check a token availability. For now, we assume useContent handles isAdmin logic.
    if (!isAdmin) return null;

    return (
        <button
            onClick={toggleEditMode}
            className={`fixed bottom-24 sm:bottom-4 right-4 z-50 p-3 rounded-full shadow-lg transition-all ${isEditMode ? 'bg-brand-gold text-slate-900' : 'bg-white text-slate-800 border border-slate-200'}`}
            title="Toggle Edit Mode"
        >
            <Edit2 size={24} />
        </button>
    );
};

const FadeIn = ({ children, delay = 0, className }: { children: React.ReactNode, delay?: number, className?: string }) => {
    const ref = useRef(null);
    const isInView = useInView(ref, { once: true, margin: "-50px" });

    return (
        <motion.div
            ref={ref}
            initial={{ opacity: 0, y: 30 }}
            animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 30 }}
            transition={{ duration: 0.8, delay, ease: "easeOut" }}
            className={className}
        >
            {children}
        </motion.div>
    );
};

export default function Home({ bookingStatus = null, fromPrices, googleUrl }: { bookingStatus?: BookingStatus | null; fromPrices: FromPrices; googleUrl?: string }) {
    const { scrollY } = useScroll();
    const y1 = useTransform(scrollY, [0, 500], [0, 150]);
    const opacityHero = useTransform(scrollY, [0, 800], [1, 0]);
    const [isBookingOpen, setIsBookingOpen] = useState(false);
    const { content } = useContent();
    const freeNightsDeal = parseFreeNightsSettings(content).enabled;
    const property = useProperty();
    const images = property.heroImages;
    const { currentImage } = useHeroSlider(images);

    return (
        <main className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-brand-gold selection:text-slate-900">
            <LazyBookingModal isOpen={isBookingOpen} onClose={() => setIsBookingOpen(false)} />
            <PhoneBookingBar onBook={() => setIsBookingOpen(true)} price={{ label: "Rooms from", price: fromPrices.room }} bookingStatus={bookingStatus} />
            <AdminControls />

            {/* Hero Section. Bottom padding clears the stats card, which is pulled up over it. */}
            <section className="relative min-h-screen sm:min-h-[95vh] pt-12 pb-20 sm:pt-8 sm:pb-28 flex items-center justify-center overflow-hidden">
                <motion.div
                    className="absolute inset-0 z-0"
                    style={{ y: y1 }}
                >
                    <HeroImageSlider images={images} />
                </motion.div>

                {/* No entrance animation: it kept the headline invisible until JavaScript loaded. */}
                <motion.div
                    className="relative z-10 text-center max-w-5xl px-4 sm:px-6"
                    style={{ opacity: opacityHero }}
                >
                    <div className="mb-4 inline-block px-4 py-1.5 rounded-full border border-white/30 bg-white/10 backdrop-blur-md text-white/90 text-sm font-medium tracking-wider uppercase">
                        <EditableText id="hero_pill" fallback="The Ultimate Freedom" />
                    </div>
                    <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-8xl font-serif font-bold text-white mb-4 sm:mb-6 tracking-tight drop-shadow-2xl leading-tight">
                        {property.logos ? (
                            <Image
                                src={property.logos.full.light}
                                alt={property.name}
                                width={property.logos.full.width}
                                height={property.logos.full.height}
                                priority
                                className="mx-auto h-auto w-[min(86vw,560px,64vh)] drop-shadow-[0_4px_18px_rgba(0,0,0,0.55)]"
                            />
                        ) : (
                            <EditableText id="hero_title" fallback={property.name} />
                        )}
                        <span className="block text-xl sm:text-2xl md:text-3xl lg:text-4xl font-light mt-2 sm:mt-4 italic font-sans opacity-90">
                            <EditableText id="hero_subtitle" fallback="Live Your Sierra Dream" />
                        </span>
                    </h1>
                    <p className="text-base sm:text-lg md:text-xl text-white/90 mb-8 max-w-2xl mx-auto leading-relaxed drop-shadow-lg font-light px-2">
                        <EditableText id="hero_desc" fallback="A thrilling sanctuary nestled in the Alta mountains. Where gold rushes meet powder days, and pure luxury meets the rhythmic pulse of passing trains. Vibrant, private, picture-perfect." />
                    </p>
                    <div className="mb-5 flex justify-center">
                        <BookingContactBanner tone="dark" className="max-w-xl" initial={bookingStatus} />
                    </div>
                    <motion.div
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                    >
                        <button
                            {...preloadOnIntent}
                            {...bookingButtonProps}
                            onClick={() => setIsBookingOpen(true)}
                            className="group relative inline-flex items-center justify-center px-6 sm:px-8 py-3 sm:py-4 text-slate-900 font-semibold transition-all duration-300 ease-in-out bg-brand-gold rounded-full hover:bg-yellow-500 hover:shadow-[0_0_20px_rgba(218,165,32,0.5)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-gold active:scale-95 touch-manipulation min-h-[48px]"
                        >
                            <EditableText id="hero_button" fallback="Book Your Stay" />
                            <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                        </button>
                    </motion.div>
                    <FromPriceLine prices={fromPrices} className="mt-4 text-sm sm:text-base text-white drop-shadow-lg" />
                    {freeNightsDeal && (
                        <p className="mt-5 text-white drop-shadow-lg">
                            <strong className="block text-lg sm:text-xl">{FREE_NIGHTS_HEADLINE}</strong>
                            <span className="text-sm sm:text-base">Whole house. Some dates are excluded.</span>
                        </p>
                    )}
                    <GoogleRating href={googleUrl} tone="dark" className="mt-5" />
                    <TrustStrip checkoutOnline={bookingStatus?.paused === false} tone="dark" className="mt-5 drop-shadow-lg" />
                </motion.div>

                {/* Photo Attribution */}
                {currentImage.attribution && (
                    <div className="absolute bottom-20 sm:bottom-24 right-4 sm:right-8 z-20 max-w-[90vw] sm:max-w-md">
                        <p className="text-white text-xs sm:text-sm bg-black/80 backdrop-blur-md px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg shadow-xl font-medium border border-white/30 whitespace-nowrap">
                            {currentImage.attribution}
                        </p>
                    </div>
                )}

            </section>

            {/* Quick Stats - Floating Card */}
            <div data-stats-card className="relative z-20 -mt-12 sm:-mt-20 max-w-6xl mx-auto px-4">
                <FadeIn delay={0.4}>
                    <div className="bg-white/90 backdrop-blur-xl rounded-2xl shadow-xl p-4 sm:p-6 lg:p-8 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8 lg:divide-x divide-gray-100 border border-white/40">
                        {[
                            { icon: Users, label: "14 Guests", sub: "Perfect for reunions", id_label: "stat_1_label", id_sub: "stat_1_sub" },
                            { icon: Bed, label: "5 Bedrooms", sub: "Spacious comfort", id_label: "stat_2_label", id_sub: "stat_2_sub" },
                            { icon: Bed, label: "8 Beds", sub: "Flexible sleeping", id_label: "stat_3_label", id_sub: "stat_3_sub" },
                            { icon: Bath, label: "4.5 Baths", sub: "Luxury amenities", id_label: "stat_4_label", id_sub: "stat_4_sub" }
                        ].map((stat, i) => (
                            <div key={i} className="flex flex-col items-center text-center group cursor-default min-h-[80px] justify-center">
                                <div className="p-2 sm:p-3 rounded-full bg-brand-green/5 text-brand-green mb-2 sm:mb-3 group-hover:bg-brand-green group-hover:text-white transition-colors duration-300">
                                    <stat.icon className="w-5 h-5 sm:w-6 sm:h-6" />
                                </div>
                                <span className="font-serif font-bold text-lg sm:text-xl text-slate-900">
                                    <EditableText id={stat.id_label} fallback={stat.label} />
                                </span>
                                <span className="text-xs sm:text-sm text-slate-500 mt-1">
                                    <EditableText id={stat.id_sub} fallback={stat.sub} />
                                </span>
                            </div>
                        ))}
                    </div>
                </FadeIn>
                <FadeIn delay={0.5}>
                    <AmenityList amenities={property.amenities} className="mt-6" />
                </FadeIn>
            </div>

            {/* Intro / About */}
            <section className="py-16 sm:py-24 md:py-32 px-4 sm:px-6">
                <div className="max-w-4xl mx-auto text-center">
                    <FadeIn>
                        <h2 className="text-brand-green text-xs sm:text-sm font-bold tracking-widest uppercase mb-3 sm:mb-4">
                            <EditableText id="intro_small" fallback="A Train Lover's Paradise" />
                        </h2>
                        <h3 className="font-serif text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-slate-900 mb-6 sm:mb-8 leading-tight px-2">
                            <EditableText id="intro_title" fallback="Embrace the Rhythm." /> <span className="text-brand-gold-dark italic"><EditableText id="intro_title_accent" fallback="Live Your Adventure." /></span>
                        </h3>
                    </FadeIn>
                    <FadeIn delay={0.2}>
                        <p className="text-base sm:text-lg md:text-xl text-slate-600 leading-relaxed max-w-3xl mx-auto px-2">
                            <EditableText id="intro_desc" fallback="Immerse yourself in beauty all around you. Whether it's the thrill of winter ski resorts, the rush of spring fishing, or the excitement of summer gold prospecting, Whistle Inn is your perfect basecamp. With the rhythmic symphony of passing trains as your soundtrack. Without the crowds. Just pure, unadulterated adventure in nature's embrace." />
                        </p>
                    </FadeIn>
                </div>
            </section>

            <TrustSections googleUrl={googleUrl} />

            {/* Parallax Gallery Strip */}
            <section className="py-8 sm:py-10 bg-black overflow-hidden relative">
                <div className="absolute inset-0 opacity-20 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')]"></div>
                <div className="max-w-7xl mx-auto px-4 relative z-10">
                    <FadeIn>
                        <h2 className="text-white font-serif text-2xl sm:text-3xl md:text-4xl mb-8 sm:mb-12 text-center px-2">
                            <EditableText id="highlights_title" fallback="Highlights of the Estate" />
                        </h2>
                    </FadeIn>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 h-auto sm:h-[600px] md:h-96">

                        {[
                            { src: "/pool.webp", title: "Saltwater Pool", sub: "Private · Heating Available", imgKey: "highlight_img_0" },
                            { src: "/fullkitchen.webp", title: "Chef's Kitchen", sub: "Gather & Feast", imgKey: "highlight_img_1" },
                            { src: "/DiningArea.webp", title: "Dining Area", sub: "Gather Together", imgKey: "highlight_img_2" },
                            { src: "/balcony.webp", title: "Scenic Views", sub: "Sierra Mountains", imgKey: "highlight_img_3" }
                        ].map((item, idx) => (
                            <motion.div
                                key={idx}
                                className="relative h-64 sm:h-full rounded-xl overflow-hidden group cursor-pointer"
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.1 }}
                                viewport={{ once: true }}
                            >
                                <Image
                                    src={content[item.imgKey] || item.src}
                                    alt={item.title}
                                    fill
                                    // Wider than the tile: a 3:2 photo has to cover its height.
                                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 60vw, 576px"
                                    className="object-cover transition-transform duration-700 ease-in-out group-hover:scale-110"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity" />
                                <div className="absolute bottom-6 left-6 text-white translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                                    <h3 className="font-serif text-2xl font-bold">{item.title}</h3>
                                    <p className="text-white/80 text-sm mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-100">{item.sub}</p>
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    {/* Gallery CTA */}
                    <div className="text-center mt-10">
                        <a
                            href="/gallery"
                            className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 text-white border border-white/30 hover:border-white/60 rounded-full font-semibold transition-all backdrop-blur-sm"
                        >
                            View Full Photo Gallery →
                        </a>
                    </div>
                </div>
            </section>

            {/* Local Adventures Section - NEW */}
            <section className="py-24 bg-white">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="text-center mb-16">
                        <FadeIn>
                            <h2 className="text-brand-green text-sm font-bold tracking-widest uppercase mb-4">
                                <EditableText id="adventures_small" fallback="Adventure Awaits" />
                            </h2>
                            <h3 className="font-serif text-4xl md:text-5xl font-bold text-slate-900 mb-6">
                                <EditableText id="adventures_title" fallback="Your Playground in the Wild" />
                            </h3>
                            <p className="text-lg text-slate-600 max-w-3xl mx-auto">
                                <EditableText id="adventures_desc" fallback="Beyond the comfort of Whistle Inn, a world of natural beauty and excitement awaits. Explore the stunning Sierra Nevada foothills, where every season offers a new adventure." />
                            </p>
                        </FadeIn>
                    </div>

                    {/* Image Gallery Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-20">
                        {[
                            { src: "/1650.jpg", alt: "Kids Snow Tubing Fun" },
                            { src: "/fullbath1.jpg", alt: "Fly Fishing on American River" },
                            { src: "/fullbath2.webp", alt: "Scenic Sierra Hiking" },
                            { src: "/fullbath3.webp", alt: "Family Snow Play" },
                            { src: "/fullbath4.webp", alt: "Gold Panning Adventure" },
                            { src: "/pool@night.webp", alt: "Skiing and Snowboarding" },
                        ].map((image, idx) => (
                            <FadeIn key={idx} delay={idx * 0.1}>
                                <div className="relative h-72 w-full rounded-xl overflow-hidden shadow-lg group">
                                    <Image
                                        src={tileSrc(content[`adventure_img_${idx}`] || image.src)}
                                        alt={image.alt}
                                        fill
                                        sizes="(max-width: 640px) 100vw, 512px"
                                        className="object-cover transition-transform duration-500 group-hover:scale-110"
                                    />
                                </div>
                            </FadeIn>
                        ))}
                    </div>

                    {/* Ski Resorts Section */}
                    <div className="grid md:grid-cols-2 gap-12 items-center mb-20">
                        <FadeIn>
                            <div className="relative h-96 rounded-2xl overflow-hidden shadow-2xl">
                                <Image
                                    src={content['resort_img'] || "/Poolrock.webp"}
                                    alt="Skiing in the Sierra Nevada"
                                    fill
                                    sizes="(min-width: 600px) and (max-width: 768px) 100vw, 600px"
                                    className="object-cover"
                                />
                            </div>
                        </FadeIn>
                        <FadeIn delay={0.2}>
                            <div>
                                <div className="inline-flex items-center gap-2 mb-4 text-brand-gold-dark">
                                    <Snowflake className="w-5 h-5" />
                                    <span className="text-sm font-bold tracking-widest uppercase">
                                        <EditableText id="winter_small" fallback="Winter Wonderland" />
                                    </span>
                                </div>
                                <h3 className="font-serif text-3xl md:text-4xl font-bold text-slate-900 mb-6">
                                    <EditableText id="winter_title" fallback="World-Class Ski Resorts Nearby" />
                                </h3>
                                <p className="text-lg text-slate-600 mb-4 leading-relaxed">
                                    <EditableText id="winter_desc_1" fallback="Just a short drive from Whistle Inn, you'll find some of California's most renowned ski resorts. Embrace the thrill of fresh powder at world-class destinations like Dodge Ridge, Bear Valley, and the legendary resorts of Lake Tahoe, offering slopes for every skill level and breathtaking views of the snow-capped Sierra Nevada." />
                                </p>
                                <p className="text-lg text-slate-600 leading-relaxed">
                                    <EditableText id="winter_desc_2" fallback="Whether you're a seasoned pro or trying skiing or snowboarding for the first time, the nearby resorts promise unforgettable winter adventures and cozy après-ski moments." />
                                </p>
                            </div>
                        </FadeIn>
                    </div>

                    {/* Fly Fishing Section */}
                    <div className="grid md:grid-cols-2 gap-12 items-center mb-20">
                        <FadeIn className="order-2 md:order-1">
                            <div>
                                <div className="inline-flex items-center gap-2 mb-4 text-brand-green">
                                    <Fish className="w-5 h-5" />
                                    <span className="text-sm font-bold tracking-widest uppercase">
                                        <EditableText id="fishing_small" fallback="Pristine Waters" />
                                    </span>
                                </div>
                                <h3 className="font-serif text-3xl md:text-4xl font-bold text-slate-900 mb-6">
                                    <EditableText id="fishing_title" fallback="Fly Fishing on the American & Truckee Rivers" />
                                </h3>
                                <p className="text-lg text-slate-600 mb-4 leading-relaxed">
                                    <EditableText id="fishing_desc_1" fallback="The American and Truckee Rivers, celebrated for their pristine waters and abundant trout, are just moments away. Cast your line into crystal-clear streams amidst stunning natural beauty, where the rhythm of the river and the challenge of the catch offer an exhilarating adventure." />
                                </p>
                                <p className="text-lg text-slate-600 leading-relaxed">
                                    <EditableText id="fishing_desc_2" fallback="Experience the thrill of fly fishing in one of Northern California's most picturesque settings—perfect for both seasoned anglers and those looking to discover a new passion." />
                                </p>
                            </div>
                        </FadeIn>
                        <FadeIn delay={0.2} className="order-1 md:order-2">
                            <div className="relative h-96 rounded-2xl overflow-hidden shadow-2xl">
                                <Image
                                    src={content['fishing_img'] || "/Poolrock.webp"}
                                    alt="Fly Fishing on American River"
                                    fill
                                    sizes="(min-width: 600px) and (max-width: 768px) 100vw, 600px"
                                    className="object-cover"
                                />
                            </div>
                        </FadeIn>
                    </div>

                    {/* Train Lovers Paradise Section */}
                    <div className="text-center py-16 max-w-4xl mx-auto">
                        <FadeIn>
                            <div className="inline-flex items-center gap-2 mb-4 text-brand-gold-dark">
                                <Mountain className="w-5 h-5" />
                                <span className="text-sm font-bold tracking-widest uppercase">
                                    <EditableText id="serenity_small" fallback="Railroad Paradise" />
                                </span>
                            </div>
                            <h3 className="font-serif text-3xl md:text-4xl font-bold text-slate-900 mb-6">
                                <EditableText id="serenity_title" fallback="A Train Enthusiast's Dream Destination" />
                            </h3>
                            <p className="text-lg text-slate-600 mb-4 leading-relaxed">
                                <EditableText id="serenity_desc_1" fallback="Whistle Inn offers more than just a place to stay—it's an invitation to experience the magic of railroading in a majestic setting, perfectly positioned along active railroad tracks. Here, the sounds are the powerful rumble of locomotives and the melodic whistle of passing trains." />
                            </p>
                            <p className="text-lg text-slate-600 mb-4 leading-relaxed">
                                <EditableText id="serenity_desc_2" fallback="Watch freight trains thunder by with their colorful cargo containers, passenger trains glide through with their rhythmic clatter, and feel the earth vibrate with each mighty passage. The nearby railroad corridor offers endless opportunities for train watching, photography, and experiencing the romance of rail travel." />
                            </p>
                            <p className="text-xl text-brand-green font-semibold italic">
                                <EditableText id="serenity_accent" fallback="Discover the heartbeat of the Sierra Foothills railroad." />
                            </p>
                        </FadeIn>
                    </div>
                </div>
            </section>

            {/* Train Notice - Transparent Disclosure */}
            <section className="py-12 bg-amber-50 border-y-2 border-amber-200">
                <div className="max-w-4xl mx-auto px-6 text-center">
                    <FadeIn>
                        <div className="bg-white rounded-lg shadow-md p-8 border-l-4 border-amber-500">
                            <h3 className="font-serif text-2xl md:text-3xl font-bold text-slate-900 mb-4">
                                <EditableText id="train_notice_title" fallback="About the Railroad" />
                            </h3>
                            <p className="text-lg text-slate-700 leading-relaxed">
                                <EditableText id="train_notice_desc" fallback="Enjoy views of the historic railroad from the property. Trains pass through the area periodically adding to the authentic Sierra mountain experience. While most guests find it charming, train noise may be noticeable at times." />
                            </p>
                        </div>
                    </FadeIn>
                </div>
            </section>

            {/* Accommodations - Staggered Grid */}
            <section className="py-24 bg-stone-50">
                <div className="max-w-7xl mx-auto px-4">
                    <div className="flex flex-col md:flex-row justify-between items-end mb-16 px-2">
                        <div>
                            <h2 className="text-brand-green text-sm font-bold tracking-widest uppercase mb-2">
                                <EditableText id="accomm_small" fallback="Accommodations" />
                            </h2>
                            <h2 className="font-serif text-4xl font-bold text-slate-900">
                                <EditableText id="accomm_title" fallback="Sweet Dreams" />
                            </h2>
                        </div>
                        <div className="text-slate-500 mt-4 md:mt-0 max-w-md text-right md:text-right">
                            <EditableText id="accomm_desc" fallback="Five beautifully curated bedrooms designed for rest and relaxation after a day of mountain adventures." />
                        </div>
                    </div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {property.rooms.map((room, idx) => (
                            <FadeIn key={room.slug} delay={idx * 0.1}>
                                {/* Links to the room's own page, where the long description lives */}
                                <Link href={`/rooms/${room.slug}`} className="block h-full">
                                    <div className="group bg-white rounded-xl shadow-sm hover:shadow-xl transition-all duration-500 overflow-hidden border border-stone-100 h-full">
                                        <div className="relative h-64 overflow-hidden">
                                            <Image
                                                src={room.image}
                                                alt={room.title}
                                                fill
                                                sizes="(max-width: 384px) 384px, (max-width: 768px) 100vw, (max-width: 1024px) 50vw, 400px"
                                                className="object-cover transition-transform duration-700 group-hover:scale-105"
                                            />
                                            <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-colors" />
                                        </div>
                                        <div className="p-6">
                                            <h3 className="font-serif text-xl font-bold text-slate-900 group-hover:text-brand-gold-dark transition-colors">
                                                {room.title}
                                            </h3>
                                            <div className="flex items-center mt-2 text-slate-500">
                                                <Bed className="w-4 h-4 mr-2" />
                                                <span className="text-sm font-medium">
                                                    {room.beds}
                                                </span>
                                            </div>
                                            <span className="inline-block mt-3 text-sm font-semibold text-brand-gold-dark opacity-0 group-hover:opacity-100 transition-opacity">
                                                Read more &rarr;
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            </FadeIn>
                        ))}
                    </div>
                </div>
            </section>

            <FindUs />

            {/* CTA / Footer */}
            <section data-phone-bar-space className="py-24 bg-slate-900 text-center px-6 relative overflow-hidden">
                <Image
                    src={content['footer_img'] || "/patio.webp"}
                    alt="Footer Background"
                    fill
                    className="object-cover opacity-10 absolute inset-0"
                />
                <div className="relative z-10">
                    <FadeIn>
                        <h2 className="font-serif text-4xl text-white mb-8">
                            <EditableText id="footer_title" fallback="Ready to create memories?" />
                        </h2>
                        <NewsletterSignup />
                        <div className="mt-6 flex justify-center px-4">
                            <BookingContactBanner tone="dark" className="max-w-xl" initial={bookingStatus} />
                        </div>
                        <button
                            {...preloadOnIntent}
                            {...bookingButtonProps}
                            onClick={() => setIsBookingOpen(true)}
                            className="inline-block bg-brand-gold text-slate-900 font-bold py-5 px-10 rounded-full text-lg hover:bg-white transition-all transform hover:scale-105 shadow-2xl mt-6"
                        >
                            <EditableText id="footer_button" fallback="Reserve Your Dates" />
                        </button>
                        <TrustStrip checkoutOnline={bookingStatus?.paused === false} tone="dark" className="mt-6" />
                        {/*
                          * Visible contact details. These mirror the
                          * LodgingBusiness JSON-LD in app/page.tsx — Google
                          * cross-checks structured data against what is
                          * actually on the page, so keep the two in step.
                          * Guests also simply expect to find a phone number.
                          */}
                        <address className="mt-12 not-italic text-slate-400 text-sm space-y-1">
                            <p>
                                <a
                                    href={`https://maps.google.com/?q=${encodeURIComponent(formatAddress(property.address))}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-brand-gold transition-colors"
                                >
                                    {formatAddress(property.address)}
                                </a>
                            </p>
                            <p>
                                <a href={`tel:${property.phoneE164}`} className="hover:text-brand-gold transition-colors">
                                    {property.phone}
                                </a>
                            </p>
                        </address>
                        <nav aria-label="Plan your stay" className="mt-6">
                            <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-slate-300">
                                {GUIDES.map(guide => (
                                    <li key={guide.slug}>
                                        <Link href={`/stay/${guide.slug}`} className="underline hover:text-brand-gold transition-colors">{guide.label}</Link>
                                    </li>
                                ))}
                                <li>
                                    <Link href="/faq" className="underline hover:text-brand-gold transition-colors">Guest FAQ</Link>
                                </li>
                                <li>
                                    <Link href="/house-rules" className="underline hover:text-brand-gold transition-colors">House rules</Link>
                                </li>
                                <li>
                                    <Link href="/cancellation-policy" className="underline hover:text-brand-gold transition-colors">Cancellation policy</Link>
                                </li>
                                <li>
                                    <Link href="/privacy" className="underline hover:text-brand-gold transition-colors">Privacy</Link>
                                </li>
                            </ul>
                        </nav>
                        <p className="mt-4 text-slate-500 text-sm">Hosted by {property.hostName} • &copy; {new Date().getFullYear()} {property.brandLine}</p>
                        {property.permits.strPermit && (
                            <p className="mt-1 text-slate-500 text-xs">Short-term rental permit {property.permits.strPermit}</p>
                        )}
                    </FadeIn>
                </div>
            </section>

        </main>
    );
}
