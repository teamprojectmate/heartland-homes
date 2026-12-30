import { type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';
import { ACCESS_KEY, type Access } from '../../common/decorators/access.decorator';

/** Stands before every route: it is closed unless `@Public()` or `@GuestAllowed()` says otherwise. */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
	constructor(private reflector: Reflector) {
		super();
	}

	canActivate(context: ExecutionContext) {
		const access = this.reflector.getAllAndOverride<Access | undefined>(ACCESS_KEY, [
			context.getHandler(),
			context.getClass(),
		]);
		const http = context.switchToHttp();
		const { authorization } = http.getRequest<Request>().headers;
		if (access === 'public' || (access === 'guest' && !authorization)) {
			return true;
		}

		// The answer is for one person, and a browser must not show it to the next one
		http.getResponse<Response>().setHeader('Cache-Control', 'no-store');
		return super.canActivate(context);
	}
}
