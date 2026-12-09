import Image from 'next/image';
import Link from 'next/link';
import { Home } from 'lucide-react';
import type { Property } from '@/lib/property-schema';

/**
 * The "back to the homepage" link at the top of inner pages: the property's
 * logo when it has one, otherwise the old house icon + name.
 */
export function BrandHomeLink({ property, tone = 'dark', className = '' }: {
    property: Pick<Property, 'name' | 'logos'>;
    /** `dark` logo for white headers, `light` for photo or dark headers. */
    tone?: 'dark' | 'light';
    className?: string;
}) {
    const logo = property.logos?.horizontal;
    if (!logo) {
        return (
            <Link href="/" className={`inline-flex items-center gap-2 font-medium text-sm ${className}`}>
                <Home className="w-4 h-4" aria-hidden="true" />
                Back to {property.name}
            </Link>
        );
    }
    return (
        <Link href="/" className={`inline-block ${className}`} aria-label={`${property.name} home page`}>
            <Image
                src={tone === 'light' ? logo.light : logo.dark}
                alt={property.name}
                width={logo.width}
                height={logo.height}
                className="h-10 sm:h-12 w-auto"
                priority
            />
        </Link>
    );
}
