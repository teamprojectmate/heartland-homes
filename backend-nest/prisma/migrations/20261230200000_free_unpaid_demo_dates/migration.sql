-- Prisma runs every statement on its own, so the transaction has to be written here
BEGIN;

-- All bookings of demo accounts that are confirmed or completed while their payment is not finished,
-- mostly practice ones that the daily restore turned into ordinary ones. They hold their dates forever.
-- As waiting ones they are canceled by a later visit, once the time to pay is over and Stripe agrees.
-- A payment locks its booking first, so the update has to read the payments after such a lock.
SELECT b."id" FROM "bookings" AS b
JOIN "users" AS u ON u."id" = b."userId"
WHERE u."isDemo" AND NOT b."isPractice"
ORDER BY b."id" FOR UPDATE OF b;

UPDATE "bookings" AS b
SET "status" = 'PENDING'
FROM "users" AS u, "payments" AS p
WHERE u."id" = b."userId" AND p."bookingId" = b."id"
	AND u."isDemo" AND NOT b."isPractice"
	AND b."status" IN ('CONFIRMED', 'COMPLETED')
	AND p."status" NOT IN ('PAID', 'REFUNDED');

COMMIT;
