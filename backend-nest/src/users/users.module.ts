import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
	imports: [DemoModule],
	controllers: [UsersController],
	providers: [UsersService],
	exports: [UsersService],
})
export class UsersModule {}
