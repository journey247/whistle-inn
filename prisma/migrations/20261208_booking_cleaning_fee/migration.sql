-- Keep the cleaning fee each booking paid, so cancellation refunds can return it.
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "cleaningFee" DOUBLE PRECISION;
