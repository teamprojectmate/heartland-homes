import { type NestApplicationOptions, UnsupportedMediaTypeException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { moneyAsNumber } from './common/money';
import { BodyPipe } from './common/pipes/body.pipe';

const DEFAULT_FRONTEND_URL = 'http://localhost:5173';
/** Render puts one proxy in front of the app; without this every client shares the proxy IP for rate limiting. */
const TRUSTED_PROXY_HOPS = 1;

/** Stripe signs the exact bytes of the request, so the webhook needs the body before it is parsed. */
export const APP_OPTIONS: NestApplicationOptions = { rawBody: true };

function parseCorsOrigins(configService: ConfigService): string[] {
	const raw = configService.get<string>('FRONTEND_URL', DEFAULT_FRONTEND_URL);
	return raw.split(',').map((url) => url.trim());
}

/** The body parser fails on a type without a name (`Content-Type: ;`) as if the server were broken. */
function refuseNamelessType(req: Request, _res: Response, next: NextFunction): void {
	if (req.headers['content-type']?.trim().startsWith(';')) {
		throw new UnsupportedMediaTypeException('Content type is not valid');
	}
	next();
}

/** Used by the server and by the tests, so that the tests check the app that visitors get. */
export function configureApp(app: NestExpressApplication): void {
	app.set('trust proxy', TRUSTED_PROXY_HOPS);
	app.set('json replacer', moneyAsNumber);

	app.use(helmet());
	app.use(refuseNamelessType);

	// For pages opened before the site began to ask for the API on its own address
	app.enableCors({ origin: parseCorsOrigins(app.get(ConfigService)) });

	app.useGlobalPipes(
		new BodyPipe({
			whitelist: true,
			forbidNonWhitelisted: true,
			transform: true,
		}),
	);

	app.useGlobalFilters(new GlobalExceptionFilter());
}
