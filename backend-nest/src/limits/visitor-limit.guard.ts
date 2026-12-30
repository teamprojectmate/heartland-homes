import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
	InjectThrottlerOptions,
	InjectThrottlerStorage,
	ThrottlerGuard,
	type ThrottlerLimitDetail,
	type ThrottlerModuleOptions,
	type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { visitorAddress } from './visitor-address';

/** Counts the requests of each visitor to each route. */
@Injectable()
export class VisitorLimitGuard extends ThrottlerGuard {
	private readonly proxySecret: string | undefined;

	constructor(
		@InjectThrottlerOptions() options: ThrottlerModuleOptions,
		@InjectThrottlerStorage() storage: ThrottlerStorage,
		reflector: Reflector,
		config: ConfigService,
	) {
		super(options, storage, reflector);
		this.proxySecret = config.get<string>('VISITOR_PROXY_SECRET');
	}

	/** The parent counts an IPv6 address by its first 64 bits: one home owns them all. */
	protected override getTracker(request: Request): Promise<string> {
		return super.getTracker({
			ip: visitorAddress(request.headers, this.proxySecret) ?? request.ip,
		});
	}

	/** The parent gives the header of an hour limit a name that browsers and tools do not know. */
	protected override throwThrottlingException(
		context: ExecutionContext,
		detail: ThrottlerLimitDetail,
	): Promise<void> {
		context
			.switchToHttp()
			.getResponse<Response>()
			.setHeader('Retry-After', detail.timeToBlockExpire);
		return super.throwThrottlingException(context, detail);
	}
}
