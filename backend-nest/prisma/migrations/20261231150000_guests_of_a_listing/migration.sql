-- Prisma runs every statement on its own, so the transaction has to be written here
BEGIN;

-- A change of the table waits for everybody who reads it, and all the next ones wait behind it.
-- The transactions of the API end after 5 seconds, so 10 are enough
SET LOCAL lock_timeout = '10s';

ALTER TABLE "accommodations"
	ADD COLUMN "maxGuests" INTEGER,
	ADD CONSTRAINT "accommodations_maxGuests_check" CHECK ("maxGuests" > 0);

-- Only the listings of the demo: how many guests a listing of a person takes, only the person knows
UPDATE "accommodations" SET "maxGuests" = "bedrooms" * 2
WHERE "demoKind" IS NOT NULL AND "bedrooms" > 0;

COMMIT;
