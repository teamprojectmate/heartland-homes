import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { CheckoutService } from './checkout.service';
import { PaymentRecordsService } from './payment-records.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { StripeGateway } from './stripe-gateway.service';

@Module({
	imports: [DemoModule],
	controllers: [PaymentsController],
	providers: [PaymentsService, CheckoutService, PaymentRecordsService, StripeGateway],
	exports: [PaymentsService],
})
export class PaymentsModule {}
