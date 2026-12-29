-- A repeated page number stops the migration: which payment owns that page is for a person to decide.
ALTER TABLE "payments"
	ADD COLUMN "expiresAt" TIMESTAMPTZ(3),
	ADD COLUMN "stripePaymentIntentId" TEXT,
	ADD COLUMN "refundFailedAt" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX "payments_stripeSessionId_key" ON "payments"("stripeSessionId");
CREATE UNIQUE INDEX "payments_stripePaymentIntentId_key" ON "payments"("stripePaymentIntentId");

-- The previous version set no end time, and such pages of Stripe live for 24 hours
UPDATE "payments" SET "expiresAt" = "updatedAt" + INTERVAL '24 hours'
	WHERE "status" = 'PENDING' AND "stripeSessionId" IS NOT NULL;
