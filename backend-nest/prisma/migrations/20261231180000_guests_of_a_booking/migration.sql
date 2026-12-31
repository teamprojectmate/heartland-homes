-- Prisma runs every statement on its own, so the transaction has to be written here
BEGIN;

-- As in the migration of the listings: longer than any transaction of the API
SET LOCAL lock_timeout = '10s';

-- Empty in the old rows: nobody asked these guests how many they were
ALTER TABLE "bookings"
	ADD COLUMN "guests" INTEGER,
	ADD CONSTRAINT "bookings_guests_check" CHECK ("guests" > 0);

COMMIT;
