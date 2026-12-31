import { type NestApplicationOptions, UnsupportedMediaTypeException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { moneyAsNumber } from './common/money';
import { BodyPipe } from './common/pipes/body.pipe';
import { siteAddresses } from './config/site-addresses';

const DEFAULT_FRONTEND_URL = 'http://localhost:5173';
/** Only for an app without Cloudflare in front of it, see `limits/visitor-address.ts`: `nginx.conf` or a local start. */
const TRUSTED_PROXY_HOPS = 1;

/**
 * Stripe signs the exact bytes of the request, so the webhook needs the body before it is parsed.
 * The parsers of Nest are off because they also read forms, and any site can send those here.
 */
export const APP_OPTIONS: NestApplicationOptions = { rawBody: true, bodyParser: false };

function parseCorsOrigins(configService: ConfigService): string[] {
	return siteAddresses(configService.get<string>('FRONTEND_URL', DEFAULT_FRONTEND_URL));
}

/** The body parser fails on a type without a name (`Content-Type: ;`) as if the server were broken. */
function refuseNamelessType(req: Request, _res: Response, next: NextFunction): void {
	if (req.headers['content-type']?.trim().startsWith(';')) {
		throw new UnsupportedMediaTypeException('Content type is not valid');
	}
	next();
}

/** Also for refusals: these answers hold a token or tell about a session. */
function neverStore(_req: Request, res: Response, next: NextFunction): void {
	res.setHeader('Cache-Control', 'no-store');
	next();
}

/** Used by the server and by the tests, so that the tests check the app that visitors get. */
export function configureApp(app: NestExpressApplication): void {
	app.set('trust proxy', TRUSTED_PROXY_HOPS);
	app.set('json replacer', moneyAsNumber);

	app.use(helmet());
	// For pages opened before the site began to ask for the API on its own address.
	// Before the parser, so that they can also read why a body is refused
	app.enableCors({ origin: parseCorsOrigins(app.get(ConfigService)) });
	app.use('/auth', neverStore);
	app.use(refuseNamelessType);
	app.useBodyParser('json');
	app.use(cookieParser());

	app.useGlobalPipes(
		new BodyPipe({
			whitelist: true,
			forbidNonWhitelisted: true,
			transform: true,
		}),
	);

	app.useGlobalFilters(new GlobalExceptionFilter());
}
