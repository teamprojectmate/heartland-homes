import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
	constructor(configService: ConfigService) {
		const connectionString = configService.getOrThrow<string>('DATABASE_URL');
		const adapter = new PrismaPg({ connectionString });
		const isDevelopment = configService.get<string>('NODE_ENV') === 'development';
		// Prisma prints an error together with the values of the query. Ours go through `describeError`
		super({ adapter, log: isDevelopment ? ['query', 'warn', 'error'] : ['warn'] });
	}

	async onModuleInit() {
		await this.$connect();
	}

	// Runs after the last request is answered; onModuleDestroy would break a booking in progress
	async onApplicationShutdown() {
		await this.$disconnect();
	}
}
