-- Empty only in a booking that an old version of the API made while the column was being added.
-- The guest has seen the amount of the payment; an amount of a canceled or failed one can be out of date.
UPDATE "bookings" AS b
SET "totalPrice" = COALESCE(
	(
		SELECT p."amount" FROM "payments" AS p
		WHERE p."bookingId" = b."id" AND p."status" NOT IN ('CANCELED', 'FAILED')
	),
	(b."checkOutDate" - b."checkInDate") * a."dailyRate"
)
FROM "accommodations" AS a
WHERE a."id" = b."accommodationId" AND b."totalPrice" IS NULL;

ALTER TABLE "bookings" ALTER COLUMN "totalPrice" SET NOT NULL;

-- The stays that the seed created are over, and the demo guests need a believable history.
-- A row that somebody has changed, or whose Stripe page was ever asked for, is left alone.
WITH "stays" ("guest", "listing", "checkIn", "checkOut") AS (
	VALUES
		('john.doe@booking.com', 'Cozy Apartment on Khreshchatyk', DATE '2026-04-10', DATE '2026-04-15'),
		('john.doe@booking.com', 'Royal Palace Hotel', DATE '2026-05-01', DATE '2026-05-05'),
		('jane.smith@booking.com', 'Rynok Square Apartment', DATE '2026-04-20', DATE '2026-04-25'),
		('jane.smith@booking.com', 'Seaside Villa in Arcadia', DATE '2026-06-01', DATE '2026-06-08'),
		('john.doe@booking.com', 'Bukovel Mountain Lodge', DATE '2026-12-20', DATE '2026-12-27'),
		('jane.smith@booking.com', 'Podil Hostel', DATE '2026-07-10', DATE '2026-07-14'),
		('john.doe@booking.com', 'Grand Hotel Lviv', DATE '2026-08-01', DATE '2026-08-10')
),
"paid" AS (
	UPDATE "payments" AS pay SET "status" = 'PAID'
	FROM "stays" AS s
	JOIN "users" AS u ON u."email" = s."guest"
	JOIN "accommodations" AS a ON a."name" = s."listing" AND a."demoKind" = 'SEED'
	JOIN "bookings" AS b ON b."userId" = u."id" AND b."accommodationId" = a."id"
		AND b."checkInDate" = s."checkIn" AND b."checkOutDate" = s."checkOut"
	WHERE pay."bookingId" = b."id" AND b."status" = 'PENDING' AND pay."status" = 'PENDING'
		AND pay."stripeSessionId" IS NULL AND pay."sessionUrl" IS NULL AND pay."expiresAt" IS NULL
	RETURNING pay."bookingId"
)
UPDATE "bookings" AS b SET "status" = 'COMPLETED'
FROM "paid"
WHERE b."id" = "paid"."bookingId";
