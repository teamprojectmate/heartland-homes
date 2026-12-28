-- Prices of the listings that the seed created. A row changes only while it still has the old price,
-- so a price that somebody has set stays. The owner is checked too: a visitor may have a listing
-- with the same name.
-- The unpaid payments of the seeded bookings follow, only where the price of the listing changes here:
-- that is why it is one statement. Payments of visitors stay.
WITH "prices" ("name", "oldRate", "newRate") AS (
	VALUES
		('Lviv City Center Hostel', 60, 1500),
		('Lanzheron Beach Hostel', 70, 1600),
		('Podil Hostel', 80, 1600),
		('Dnipro River Apartment', 150, 2100),
		('Modern Loft in Dnipro Center', 170, 2300),
		('Freedom Square Apartment', 180, 2300),
		('Riverside Loft', 180, 2300),
		('Deribasivska Street Apartment', 200, 2500),
		('Studio near Golden Gate', 200, 2500),
		('Forest Cabin near Lviv', 220, 2600),
		('Cozy Apartment on Khreshchatyk', 250, 2800),
		('Carpathian Cottage', 280, 3000),
		('Rynok Square Apartment', 300, 3200),
		('Kharkiv Palace Hotel', 320, 3300),
		('Family House in Obolon', 350, 3500),
		('Sea View Apartment', 350, 3500),
		('Ski Lift Hotel', 380, 3800),
		('Bukovel Mountain Lodge', 400, 3900),
		('Grand Hotel Lviv', 450, 4200),
		('Garden Villa in Lviv', 480, 4500),
		('Royal Palace Hotel', 500, 4600),
		('Seaside Villa in Arcadia', 600, 5300),
		('Pechersk Penthouse', 700, 6000)
),
"changed" AS (
	UPDATE "accommodations" AS a SET "dailyRate" = p."newRate"
	FROM "prices" AS p, "users" AS u
	WHERE u."id" = a."userId" AND u."email" = 'admin@booking.com'
		AND a."name" = p."name" AND a."dailyRate" = p."oldRate"
	RETURNING a."id", p."oldRate", p."newRate"
),
"stays" AS (
	SELECT b."id" AS "bookingId", c."oldRate", c."newRate",
		CEIL(EXTRACT(EPOCH FROM b."checkOutDate" - b."checkInDate") / 86400) AS "nights"
	FROM "bookings" AS b
	JOIN "changed" AS c ON c."id" = b."accommodationId"
	JOIN "users" AS guest ON guest."id" = b."userId"
	WHERE guest."email" IN ('john.doe@booking.com', 'jane.smith@booking.com')
)
-- A payment with a Stripe page keeps its amount: Stripe would still charge the old one
UPDATE "payments" AS pay SET "amount" = s."nights" * s."newRate"
FROM "stays" AS s
WHERE pay."bookingId" = s."bookingId" AND pay."status" = 'PENDING'
	AND pay."stripeSessionId" IS NULL AND pay."sessionUrl" IS NULL
	AND pay."amount" = s."nights" * s."oldRate";
