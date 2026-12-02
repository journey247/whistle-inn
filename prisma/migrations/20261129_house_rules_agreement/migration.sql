-- Guests agree to the house rules when they book; keep when and what they agreed to.
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "houseRulesAcceptedAt" TIMESTAMP(3);
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "houseRulesText" TEXT;
