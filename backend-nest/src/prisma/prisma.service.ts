import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
	constructor(configService: ConfigService) {
		const connectionString = configService.getOrThrow<string>('DATABASE_URL');
		const adapter = new PrismaPg({ connectionString });
		const isDevelopment = configService.get<string>('NODE_ENV') === 'development';
		super({ adapter, log: isDevelopment ? ['query', 'warn', 'error'] : ['warn', 'error'] });
	}

	async onModuleInit() {
		await this.$connect();
	}

	async onModuleDestroy() {
		await this.$disconnect();
	}
}
