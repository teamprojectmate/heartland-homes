import { type NestApplicationOptions, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { moneyAsNumber } from './common/money';

const DEFAULT_FRONTEND_URL = 'http://localhost:5173';
/** Render puts one proxy in front of the app; without this every client shares the proxy IP for rate limiting. */
const TRUSTED_PROXY_HOPS = 1;

/** Stripe signs the exact bytes of the request, so the webhook needs the body before it is parsed. */
export const APP_OPTIONS: NestApplicationOptions = { rawBody: true };

function parseCorsOrigins(configService: ConfigService): string[] {
	const raw = configService.get<string>('FRONTEND_URL', DEFAULT_FRONTEND_URL);
	return raw.split(',').map((url) => url.trim());
}

/** Used by the server and by the tests, so that the tests check the app that visitors get. */
export function configureApp(app: NestExpressApplication): void {
	app.set('trust proxy', TRUSTED_PROXY_HOPS);
	app.set('json replacer', moneyAsNumber);

	app.use(helmet());

	app.enableCors({
		origin: parseCorsOrigins(app.get(ConfigService)),
		credentials: true,
	});

	app.useGlobalPipes(
		new ValidationPipe({
			whitelist: true,
			forbidNonWhitelisted: true,
			transform: true,
		}),
	);

	app.useGlobalFilters(new GlobalExceptionFilter());
}
