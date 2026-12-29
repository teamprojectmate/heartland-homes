-- Moments were saved in UTC without saying so. A booking has days, not moments: the time is cut off.
ALTER TABLE "users"
	ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
	ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';

ALTER TABLE "accommodations"
	ALTER COLUMN "dailyRate" TYPE DECIMAL(12,2) USING ROUND("dailyRate"::numeric, 2),
	ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
	ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';

ALTER TABLE "payments"
	ALTER COLUMN "amount" TYPE DECIMAL(12,2) USING ROUND("amount"::numeric, 2),
	ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
	ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';

ALTER TABLE "bookings"
	ADD COLUMN "totalPrice" DECIMAL(12,2),
	ALTER COLUMN "checkInDate" TYPE DATE USING "checkInDate"::date,
	ALTER COLUMN "checkOutDate" TYPE DATE USING "checkOutDate"::date,
	ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC',
	ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';

-- The guest has seen the amount of the payment, so it is the price of the stay. After a canceled
-- or failed one the next try makes a new payment, and the old amount can be out of date.
UPDATE "bookings" AS b
SET "totalPrice" = COALESCE(
	(
		SELECT p."amount" FROM "payments" AS p
		WHERE p."bookingId" = b."id" AND p."status" NOT IN ('CANCELED', 'FAILED')
	),
	(b."checkOutDate" - b."checkInDate") * a."dailyRate"
)
FROM "accommodations" AS a
WHERE a."id" = b."accommodationId";

DROP INDEX "bookings_accommodationId_idx";
CREATE INDEX "bookings_accommodationId_checkOutDate_idx" ON "bookings"("accommodationId", "checkOutDate");
CREATE INDEX "bookings_createdAt_idx" ON "bookings"("createdAt");
CREATE INDEX "accommodations_createdAt_idx" ON "accommodations"("createdAt");
CREATE INDEX "payments_status_idx" ON "payments"("status");
