import { Module } from '@nestjs/common';
import { DemoService } from './demo.service';
import { DemoRestoreService } from './demo-restore.service';

@Module({
	providers: [DemoService, DemoRestoreService],
	exports: [DemoService, DemoRestoreService],
})
export class DemoModule {}
