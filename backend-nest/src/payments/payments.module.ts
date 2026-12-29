import { Module } from '@nestjs/common';
import { CheckoutService } from './checkout.service';
import { PaymentRecordsService } from './payment-records.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { SettlementService } from './settlement.service';
import { StripeGateway } from './stripe-gateway.service';
import { StripeWebhookService } from './stripe-webhook.service';
import { UnpaidBookingsService } from './unpaid-bookings.service';

@Module({
	controllers: [PaymentsController],
	providers: [
		PaymentsService,
		CheckoutService,
		SettlementService,
		PaymentRecordsService,
		StripeWebhookService,
		UnpaidBookingsService,
		StripeGateway,
	],
	exports: [SettlementService, UnpaidBookingsService],
})
export class PaymentsModule {}
