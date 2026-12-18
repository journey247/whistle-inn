-- Pre-arrival email: when each guest got it, and the owner's arrival details.
-- The details get their own table because they can hold a door code, and every
-- ContentBlock is sent to visitors with the home page. Only adds; no rewrites.
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "arrivalSentAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "ArrivalEmail" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "details" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArrivalEmail_pkey" PRIMARY KEY ("id")
);
