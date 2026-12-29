-- The API checks the same rules first. These hold also when a check is missed or two requests come
-- at once. Rows that break them stop the migration: canceling a booking is for a person to decide.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "accommodations"
	ADD CONSTRAINT "accommodations_dailyRate_check" CHECK ("dailyRate" > 0),
	ADD CONSTRAINT "accommodations_bedrooms_check" CHECK ("bedrooms" >= 0);

-- The day of check-out stays free for the next guest: daterange does not include its end
ALTER TABLE "bookings"
	ADD CONSTRAINT "bookings_dates_check" CHECK ("checkOutDate" > "checkInDate"),
	ADD CONSTRAINT "bookings_totalPrice_check" CHECK ("totalPrice" > 0),
	ADD CONSTRAINT "bookings_no_overlap" EXCLUDE USING gist (
		"accommodationId" WITH =,
		daterange("checkInDate", "checkOutDate") WITH &&
	) WHERE ("status" <> 'CANCELED');

-- A payment is a record of money, so nothing above it is deleted together with it
ALTER TABLE "payments"
	ADD CONSTRAINT "payments_amount_check" CHECK ("amount" > 0),
	DROP CONSTRAINT "payments_bookingId_fkey",
	ADD CONSTRAINT "payments_bookingId_fkey" FOREIGN KEY ("bookingId")
		REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
