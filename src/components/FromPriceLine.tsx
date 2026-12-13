import { formatDollars, type FromPrices } from "@/lib/from-price";

/** "Rooms from $110 a night, before tax", and the same for the whole house. Nothing if neither is known. */
export function FromPriceLine({ prices, className = "" }: { prices: FromPrices; className?: string }) {
    const lines = [
        { label: "Rooms from", price: prices.room },
        { label: "Whole house from", price: prices.house },
    ].flatMap(({ label, price }) => (price ? [{ label, price }] : []));
    if (lines.length === 0) return null;

    return (
        <div data-from-prices className={className}>
            {lines.map(({ label, price }) => (
                <p key={label}>
                    <strong className="font-semibold">{label} {formatDollars(price.amount)}</strong> {price.terms}
                </p>
            ))}
        </div>
    );
}
