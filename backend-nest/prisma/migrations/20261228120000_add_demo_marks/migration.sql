-- CreateEnum
CREATE TYPE "DemoKind" AS ENUM ('SEED', 'PRACTICE');

-- AlterTable
ALTER TABLE "accommodations" ADD COLUMN     "demoKind" "DemoKind";

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "isPractice" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false;

-- Mark the rows that the seed created before these columns existed
UPDATE "users" SET "isDemo" = true
WHERE "email" IN ('admin@booking.com', 'john.doe@booking.com', 'jane.smith@booking.com');

-- The owner is checked too: a visitor may have a listing with the same name
UPDATE "accommodations" AS a SET "demoKind" = 'SEED'
FROM "users" AS u
WHERE u."id" = a."userId" AND u."email" = 'admin@booking.com' AND a."name" IN (
	'Cozy Apartment on Khreshchatyk',
	'Royal Palace Hotel',
	'Family House in Obolon',
	'Podil Hostel',
	'Riverside Loft',
	'Studio near Golden Gate',
	'Pechersk Penthouse',
	'Rynok Square Apartment',
	'Forest Cabin near Lviv',
	'Grand Hotel Lviv',
	'Lviv City Center Hostel',
	'Garden Villa in Lviv',
	'Seaside Villa in Arcadia',
	'Deribasivska Street Apartment',
	'Lanzheron Beach Hostel',
	'Sea View Apartment',
	'Bukovel Mountain Lodge',
	'Carpathian Cottage',
	'Ski Lift Hotel',
	'Dnipro River Apartment',
	'Modern Loft in Dnipro Center',
	'Freedom Square Apartment',
	'Kharkiv Palace Hotel'
);
