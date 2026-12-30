import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccommodationsModule } from './accommodations/accommodations.module';
import { AuthModule } from './auth/auth.module';
import { JsonOnlyGuard } from './auth/guards/json-only.guard';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { BookingsModule } from './bookings/bookings.module';
import { validate } from './config/env.validation';
import { HealthController } from './health/health.controller';
import { LIMIT_SETTINGS } from './limits/limits';
import { VisitorLimitGuard } from './limits/visitor-limit.guard';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			validate,
		}),
		ThrottlerModule.forRoot(LIMIT_SETTINGS),
		PrismaModule,
		AuthModule,
		UsersModule,
		AccommodationsModule,
		BookingsModule,
		PaymentsModule,
	],
	controllers: [HealthController],
	// In this order: a POST of another site uses up nobody's limit, a request over the limit costs
	// no query, and the role needs the person of the sign-in
	providers: [
		{ provide: APP_GUARD, useClass: JsonOnlyGuard },
		{ provide: APP_GUARD, useClass: VisitorLimitGuard },
		{ provide: APP_GUARD, useClass: JwtAuthGuard },
		{ provide: APP_GUARD, useClass: RolesGuard },
	],
})
export class AppModule {}
