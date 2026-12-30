import {
	type CanActivate,
	type ExecutionContext,
	Injectable,
	UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request } from 'express';

/**
 * A form on another site can send a request here without asking, but never one with JSON.
 * Without this rule it could sign a visitor out, or in to a foreign account.
 */
@Injectable()
export class JsonOnlyGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		if (!context.switchToHttp().getRequest<Request>().is('application/json')) {
			throw new UnsupportedMediaTypeException('Only JSON is accepted');
		}
		return true;
	}
}
