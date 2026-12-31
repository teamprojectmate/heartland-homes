import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
/** A request over a limit is not counted by this limit and does not make the wait longer. */
const NO_BLOCK = 0;

/** Requests of one visitor to one route. */
export const PER_MINUTE = {
	usual: 120,
	/** Sign-in, demo, registration. */
	signIn: 10,
	/** The page asks for a new token at each reload. */
	refresh: 60,
	/** New listing, booking or payment. */
	create: 10,
	/** Each one asks Stripe. */
	checkPayment: 30,
};
export const PER_HOUR = {
	/** Otherwise one visitor could take the dates of every listing within half an hour. */
	newBooking: 20,
	newAccommodation: 10,
};

/** Instead of the usual limit of a minute. */
export const MinuteLimit = Reflector.createDecorator<number>();
/** Together with the limit of a minute. */
export const HourLimit = Reflector.createDecorator<number>();

const reflector = new Reflector();
const minuteLimitOf = (route: ExecutionContext): number =>
	reflector.get(MinuteLimit, route.getHandler()) ?? PER_MINUTE.usual;
const hourLimitOf = (route: ExecutionContext): number | undefined =>
	reflector.get(HourLimit, route.getHandler());

export const LIMIT_SETTINGS: ThrottlerModuleOptions = {
	throttlers: [
		{ ttl: MINUTE_MS, limit: minuteLimitOf, blockDuration: NO_BLOCK },
		{
			name: 'hour',
			ttl: HOUR_MS,
			limit: (route) => hourLimitOf(route) ?? 0,
			skipIf: (route) => hourLimitOf(route) === undefined,
			blockDuration: NO_BLOCK,
		},
	],
	errorMessage: 'Too many requests',
};
