import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { PaymentsModule } from '../payments/payments.module';
import { AccommodationsController } from './accommodations.controller';
import { AccommodationsService } from './accommodations.service';

@Module({
	imports: [DemoModule, PaymentsModule],
	controllers: [AccommodationsController],
	providers: [AccommodationsService],
	exports: [AccommodationsService],
})
export class AccommodationsModule {}
