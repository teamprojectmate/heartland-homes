import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { SESSION_LIFETIME_MS } from './auth.constants';

const COOKIE_NAME = 'heartland_session';
/** 32 bytes in base64url. */
const KEY_FORM = /^[\w-]{43}$/;

/** The key of the session in the browser, out of reach of scripts. */
@Injectable()
export class SessionCookie {
	private readonly options: CookieOptions;

	constructor(config: ConfigService) {
		this.options = {
			httpOnly: true,
			// The site in Docker and in development has no https
			secure: config.get<string>('NODE_ENV') === 'production',
			sameSite: 'lax',
			// As the browser sees it: the site passes /api on without the prefix
			path: '/api/auth',
		};
	}

	read(request: Request): string | undefined {
		// The parser turns a value that starts with `j:` into an object
		const value: unknown = request.cookies[COOKIE_NAME];
		return typeof value === 'string' && KEY_FORM.test(value) ? value : undefined;
	}

	set(response: Response, key: string): void {
		response.cookie(COOKIE_NAME, key, { ...this.options, maxAge: SESSION_LIFETIME_MS });
	}

	clear(response: Response): void {
		response.clearCookie(COOKIE_NAME, this.options);
	}
}
