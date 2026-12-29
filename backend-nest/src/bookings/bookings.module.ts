import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { PaymentsModule } from '../payments/payments.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
	imports: [DemoModule, PaymentsModule],
	controllers: [BookingsController],
	providers: [BookingsService],
	exports: [BookingsService],
})
export class BookingsModule {}
