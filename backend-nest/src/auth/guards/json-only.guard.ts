import {
	type CanActivate,
	type ExecutionContext,
	Injectable,
	UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request } from 'express';

/**
 * A page of another site can send a POST here without asking, but never one with JSON. Without this
 * rule it could sign a visitor out, or in to a foreign account, or use up their limits.
 */
@Injectable()
export class JsonOnlyGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		const request = context.switchToHttp().getRequest<Request>();
		if (request.method === 'POST' && !request.is('application/json')) {
			throw new UnsupportedMediaTypeException('Only JSON is accepted');
		}
		return true;
	}
}
