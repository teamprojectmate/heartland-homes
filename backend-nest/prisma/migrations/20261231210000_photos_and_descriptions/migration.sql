-- Prisma runs every statement on its own, so the transaction has to be written here
BEGIN;

-- As in the migration of the listings: longer than any transaction of the API
SET LOCAL lock_timeout = '10s';

ALTER TABLE "accommodations"
	ADD COLUMN "images" TEXT[] NOT NULL DEFAULT '{}',
	ADD COLUMN "description" TEXT,
	ADD COLUMN "descriptionUk" TEXT;

COMMIT;
