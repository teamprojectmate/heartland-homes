import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
	imports: [DemoModule],
	controllers: [BookingsController],
	providers: [BookingsService],
	exports: [BookingsService],
})
export class BookingsModule {}
