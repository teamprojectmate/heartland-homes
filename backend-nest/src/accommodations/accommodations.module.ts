import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { AccommodationsController } from './accommodations.controller';
import { AccommodationsService } from './accommodations.service';

@Module({
	imports: [DemoModule],
	controllers: [AccommodationsController],
	providers: [AccommodationsService],
	exports: [AccommodationsService],
})
export class AccommodationsModule {}
