import { Check, ChefHat, Flame, Mountain, Snowflake, Tv, Waves, WashingMachine, Wifi, Car, Martini, ShowerHead, Fence, TrainFront, type LucideIcon } from 'lucide-react';

/**
 * The owner's amenity list (Admin → Settings → Property → Stay rules), shown to
 * guests as small labelled chips. Names are free text, so the icon is a best
 * guess from keywords, with a plain check mark for anything unrecognised.
 *
 * No hooks: used by the client homepage and the server room pages alike.
 */
const ICONS: [RegExp, LucideIcon][] = [
    [/wi-?fi|internet/i, Wifi],
    [/pool|hot ?tub|spa/i, Waves],
    [/kitchen|chef|cook/i, ChefHat],
    [/train|rail/i, TrainFront],
    [/balcony|view|deck|patio/i, Mountain],
    [/fire ?place|fire ?pit|bbq|grill/i, Flame],
    [/air ?con|a\/?c\b/i, Snowflake],
    [/tv|television|stream/i, Tv],
    [/wash|dryer|laundry/i, WashingMachine],
    [/parking|garage/i, Car],
    [/\bbar\b/i, Martini],
    [/shower|restroom|bathroom/i, ShowerHead],
    [/fence|yard|garden/i, Fence],
];

export function amenityIcon(name: string): LucideIcon {
    return ICONS.find(([re]) => re.test(name))?.[1] ?? Check;
}

export function AmenityList({ amenities, className = '' }: { amenities: string[]; className?: string }) {
    const names = amenities.map(a => a.trim()).filter(Boolean);
    if (names.length === 0) return null;
    return (
        <ul aria-label="Amenities" className={`flex flex-wrap justify-center gap-2 sm:gap-3 ${className}`}>
            {names.map(name => {
                const Icon = amenityIcon(name);
                return (
                    <li key={name} className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-sm text-slate-700 shadow-sm">
                        <Icon className="w-4 h-4 text-brand-green" aria-hidden="true" />
                        {name}
                    </li>
                );
            })}
        </ul>
    );
}
