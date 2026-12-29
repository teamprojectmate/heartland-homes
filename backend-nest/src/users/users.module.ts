import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { PaymentsModule } from '../payments/payments.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
	imports: [DemoModule, PaymentsModule],
	controllers: [UsersController],
	providers: [UsersService],
	exports: [UsersService],
})
export class UsersModule {}
