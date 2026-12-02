-- Pool heating add-on: days picked and fee charged, per booking.
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "poolHeatDays" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "poolHeatFee" DOUBLE PRECISION NOT NULL DEFAULT 0;
