import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { describeApi } from './api-docs';
import { AppModule } from './app.module';
import { APP_OPTIONS, configureApp } from './configure-app';

const DEFAULT_PORT = 3000;

async function bootstrap() {
	const app = await NestFactory.create<NestExpressApplication>(AppModule, APP_OPTIONS);
	configureApp(app);
	// On a stop signal finish the current requests and close the database connections
	app.enableShutdownHooks();

	SwaggerModule.setup('api/docs', app, describeApi(app));

	const port = app.get(ConfigService).get<number>('PORT', DEFAULT_PORT);
	await app.listen(port);
}

bootstrap();
