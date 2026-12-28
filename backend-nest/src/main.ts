import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { APP_OPTIONS, configureApp } from './configure-app';

const DEFAULT_PORT = 3000;

async function bootstrap() {
	const app = await NestFactory.create<NestExpressApplication>(AppModule, APP_OPTIONS);
	configureApp(app);
	// On a stop signal finish the current requests and close the database connections
	app.enableShutdownHooks();

	const swaggerConfig = new DocumentBuilder()
		.setTitle('Heartland Homes API')
		.setDescription('Accommodation booking API')
		.setVersion('1.0')
		.addBearerAuth()
		.build();

	const document = SwaggerModule.createDocument(app, swaggerConfig);
	SwaggerModule.setup('api/docs', app, document);

	const port = app.get(ConfigService).get<number>('PORT', DEFAULT_PORT);
	await app.listen(port);
}

bootstrap();
