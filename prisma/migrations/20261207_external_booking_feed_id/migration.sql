-- Tie each imported calendar block to the feed it came from, so two feeds that
-- share a source label ("Airbnb") no longer wipe each other's blocks.
ALTER TABLE "ExternalBooking" ADD COLUMN IF NOT EXISTS "feedId" TEXT;
CREATE INDEX IF NOT EXISTS "ExternalBooking_feedId_idx" ON "ExternalBooking"("feedId");

-- Backfill rows the sync already imported (their note names the feed).
UPDATE "ExternalBooking" e
SET "feedId" = f."id"
FROM "ICalFeed" f
WHERE e."feedId" IS NULL
  AND e."source" = f."source"
  AND e."notes" = 'Imported from ' || f."name" || ' iCal feed';
