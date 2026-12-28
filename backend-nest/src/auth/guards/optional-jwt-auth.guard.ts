import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * For public routes that show more to a signed-in person. A bad token is still 401 and not a guest:
 * the page then renews it, and the owner does not lose their own listing.
 */
export class OptionalJwtAuthGuard extends JwtAuthGuard {
	canActivate(context: ExecutionContext) {
		const { authorization } = context.switchToHttp().getRequest<Request>().headers;
		return authorization ? super.canActivate(context) : true;
	}
}
