-- Prisma runs every statement on its own, so the transaction has to be written here
BEGIN;

-- As in the migration of the listings: longer than any transaction of the API
SET LOCAL lock_timeout = '10s';

-- Sessions have their own table, and the running API does not read this column any more
ALTER TABLE "users" DROP COLUMN "refreshToken";

COMMIT;
