import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/adminAuth';
import { updatePricingAndStripe } from '@/lib/stripe-products';
import { notifyAdminOfChange, NotificationType } from '@/lib/notifications';
import { getLaunchGate } from '@/lib/checkout-settings';
import { FREE_NIGHTS_KEYS } from '@/lib/free-nights';
import { settingValueError } from '@/lib/setting-values';

export const dynamic = 'force-dynamic';

/** Settings behind the "from $X" prices on the public pages. */
const PRICE_KEYS = ['base_weekday_price', 'base_weekend_price', 'cleaning_fee', 'room_cleaning_fee', 'minimum_nights', 'room_minimum_nights'];

// GET all content blocks
export async function GET(request: Request) {
    try {
        // Verify admin token
        await requireAdmin(request);

        const blocks = await prisma.contentBlock.findMany({
            orderBy: { key: 'asc' }
        });
        return NextResponse.json(blocks);
    } catch (error) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
}

// PUT (Upsert) content block
export async function PUT(request: Request) {
    try {
        await requireAdmin(request);

        const body = await request.json();

        const { key, value, label, type, section, category } = body;

        if (!key) return NextResponse.json({ error: 'Missing key' }, { status: 400 });

        const invalid = settingValueError(key, value);
        if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

        // Checkout stays paused until the launch gate opens; say what is missing
        // rather than saving a switch that would silently do nothing.
        if (key === 'online_checkout_enabled' && String(value).trim() === 'true') {
            const gate = await getLaunchGate();
            if (!gate.ready) {
                const missing = gate.items.filter(i => !i.ok);
                return NextResponse.json(
                    { error: `Finish these first: ${missing.map(i => i.label).join('; ')}`, missing },
                    { status: 409 }
                );
            }
        }

        // Upsert allows creating if not exists, or updating value
        const block = await prisma.contentBlock.upsert({
            where: { key },
            update: {
                value,
                // Update metadata if provided, otherwise keep existing
                ...(label && { label }),
                ...(type && { type }),
                ...(section && { section }),
                ...(category && { category })
            },
            create: {
                key,
                value,
                label: label || key,
                type: type || 'text',
                section: section || 'Other',
                category: category || 'General'
            }
        });

        // The deal is advertised on cached pages: switching it must show right away.
        if (Object.values<string>(FREE_NIGHTS_KEYS).includes(key)) revalidatePath('/', 'layout');
        // Cached pages advertise these; don't leave an old price up.
        if (PRICE_KEYS.includes(key)) revalidatePath('/', 'layout');

        // Base pricing changed: tell the owner and keep Stripe's products in step
        if (['base_weekday_price', 'base_weekend_price', 'cleaning_fee', 'minimum_nights'].includes(key)) {

            // Update Stripe products if cleaning fee or base rates changed
            if (key === 'cleaning_fee' || key === 'base_weekday_price' || key === 'base_weekend_price') {
                try {
                    // Determine old and new values for notification
                    let oldValue = '0';
                    let newValue = '0';

                    if (key === 'cleaning_fee') {
                        const oldBlock = await prisma.contentBlock.findUnique({ where: { key: 'cleaning_fee' } });
                        oldValue = oldBlock ? oldBlock.value : '0';
                        const cleaningBlock = await prisma.contentBlock.findUnique({ where: { key: 'cleaning_fee' } });
                        newValue = cleaningBlock ? cleaningBlock.value : '0';
                    } else if (key === 'base_weekday_price') {
                        const oldBlock = await prisma.contentBlock.findUnique({ where: { key: 'base_weekday_price' } });
                        oldValue = oldBlock ? oldBlock.value : '0';
                        const newBlock = await prisma.contentBlock.findUnique({ where: { key: 'base_weekday_price' } });
                        newValue = newBlock ? newBlock.value : '0';
                    } else if (key === 'base_weekend_price') {
                        const oldBlock = await prisma.contentBlock.findUnique({ where: { key: 'base_weekend_price' } });
                        oldValue = oldBlock ? oldBlock.value : '0';
                        const newBlock = await prisma.contentBlock.findUnique({ where: { key: 'base_weekend_price' } });
                        newValue = newBlock ? newBlock.value : '0';
                    }

                    // Send notification for pricing change (best-effort)
                    try {
                        await notifyAdminOfChange(NotificationType.ADMIN_PRICE_CHANGE, oldValue, newValue, 'Admin');
                    } catch (notificationError) {
                        console.error(`Failed to send pricing change notification:`, notificationError);
                    }

                    // Fetch current values for weekday/weekend/cleaning to update Stripe
                    const weekdayBlock = await prisma.contentBlock.findUnique({ where: { key: 'base_weekday_price' } });
                    const weekendBlock = await prisma.contentBlock.findUnique({ where: { key: 'base_weekend_price' } });
                    const cleaningBlock = await prisma.contentBlock.findUnique({ where: { key: 'cleaning_fee' } });

                    const weekdayPrice = weekdayBlock ? parseFloat(weekdayBlock.value) : 0;
                    const weekendPrice = weekendBlock ? parseFloat(weekendBlock.value) : 0;
                    const cleaningFee = cleaningBlock ? parseFloat(cleaningBlock.value) : 0;

                    // Update Stripe products asynchronously (don't block the response)
                    updatePricingAndStripe(weekdayPrice, weekendPrice, cleaningFee)
                        .then(result => {
                            if (result) {
                                console.log('Stripe pricing products updated successfully');
                            } else {
                                console.warn('Stripe update failed, but pricing cache was invalidated');
                            }
                        })
                        .catch(error => {
                            console.error('Failed to update Stripe pricing products:', error);
                        });

                } catch (error) {
                    console.error('Error triggering Stripe update:', error);
                    // Don't fail the request - pricing was still updated
                }
            }
        }

        return NextResponse.json(block);
    } catch (error) {
        console.error("Content Save Error", error);
        return NextResponse.json({ error: 'Failed to save content' }, { status: 500 });
    }
}
