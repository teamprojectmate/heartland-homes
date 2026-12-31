import Stripe from 'stripe';
import { describeError, placeOf } from './describe-error';

const named = (name: string, details: object = {}, message = 'secret@test.com') =>
	Object.assign(new Error(message), { name, ...details });

describe('describeError', () => {
	it('says what an ordinary error says', () => {
		expect(describeError(new TypeError('x is not a function'))).toBe(
			'TypeError: x is not a function',
		);
		expect(describeError('text')).toBe('text');
		expect(describeError(null)).toBe('null');
	});

	it('names an error of Stripe by its codes and the number of the request', () => {
		const error = new Stripe.errors.StripeInvalidRequestError({
			type: 'invalid_request_error',
			message: 'Invalid email address: secret@test.com',
			code: 'email_invalid',
			param: 'customer_email',
			statusCode: 400,
			requestId: 'req_1',
		});
		expect(describeError(error)).toBe(
			'StripeInvalidRequestError email_invalid customer_email 400 req_1',
		);
	});

	it('tells a silent Stripe from one that cannot be reached', async () => {
		const stripe = new Stripe('sk_test', { host: '127.0.0.1', port: 1, maxNetworkRetries: 0 });
		const error = await stripe.balance.retrieve().catch((reason: unknown) => reason);
		expect(describeError(error)).toBe('StripeConnectionError ECONNREFUSED');
	});

	it('names the code, the broken rule and the model, not the values', () => {
		const cause = {
			originalCode: '23505',
			originalMessage: 'duplicate key value violates unique constraint "users_email_key"',
			detail: 'Key (email)=(secret@test.com) already exists.',
		};
		const error = named('PrismaClientKnownRequestError', {
			code: 'P2002',
			meta: { modelName: 'User', driverAdapterError: { cause } },
		});
		expect(describeError(error)).toBe(
			'PrismaClientKnownRequestError P2002 23505 users_email_key User',
		);
	});

	it.each([
		[
			'a query with a wrong field',
			named('PrismaClientValidationError'),
			'PrismaClientValidationError',
		],
		[
			'a text that repeats the input',
			named('PrismaClientKnownRequestError', {
				code: 'P2010',
				meta: {
					driverAdapterError: {
						cause: {
							originalCode: '22P02',
							originalMessage: 'invalid input: "constraint "secret""',
						},
					},
				},
			}),
			'PrismaClientKnownRequestError P2010 22P02',
		],
		[
			'an error of the driver',
			named('DriverAdapterError', {
				cause: { originalCode: '22P02', originalMessage: 'invalid input: "secret"' },
			}),
			'DriverAdapterError 22P02',
		],
	])('keeps %s to itself', (_case, error, text) => {
		expect(describeError(error)).toBe(text);
	});
});

describe('placeOf', () => {
	it('gives the lines of the code without the text, even when the text looks like one', () => {
		const place = placeOf(new Error('one\n    at secret (a.ts:1:1)'));
		expect(place).toMatch(/^at .*describe-error\.spec\.ts/);
		expect(place).not.toContain('secret');
	});

	it.each([
		['not an error', 'text'],
		['no stack', Object.assign(new Error('x'), { stack: undefined })],
		[
			'another text in the stack',
			Object.assign(new Error('x'), { stack: 'Error: y\n    at a.ts:1:1' }),
		],
	])('gives nothing: %s', (_case, error) => {
		expect(placeOf(error)).toBeUndefined();
	});
});
