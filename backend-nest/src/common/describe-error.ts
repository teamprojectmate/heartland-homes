import Stripe from 'stripe';

/** Both print values of the query, among them emails and passwords. */
const DATABASE_ERROR = /^(PrismaClient|DriverAdapterError)/;
const BROKEN_RULE = /^23/;

interface DatabaseError extends Error {
	code?: string;
	meta?: { modelName?: string; driverAdapterError?: { cause?: PostgresError } };
	cause?: PostgresError;
}

interface PostgresError {
	originalCode?: string;
	originalMessage?: string;
}

const isDatabaseError = (error: unknown): error is DatabaseError =>
	error instanceof Error && DATABASE_ERROR.test(error.name);

/** The name of the rule in the database. Texts of other errors repeat what the visitor sent. */
const brokenRule = ({ originalCode, originalMessage }: PostgresError): string | undefined =>
	BROKEN_RULE.test(originalCode ?? '')
		? originalMessage?.match(/constraint "([^"]+)"/)?.[1]
		: undefined;

/** After ETIMEDOUT Stripe may have done the work, after ECONNREFUSED it has not. Its types miss this field. */
type WithConnection = { detail?: { code?: string } };

/** The text of Stripe can repeat the email of the guest. By the number of the request its site shows the rest. */
const describeStripe = (error: Stripe.errors.StripeError & WithConnection): string => {
	const { type, code, param, statusCode, requestId, detail } = error;
	return [type, code, param, statusCode, requestId, detail?.code].filter(Boolean).join(' ');
};

/** An error for the log: what happened, and never what was in the query. */
export function describeError(error: unknown): string {
	if (error instanceof Stripe.errors.StripeError) {
		return describeStripe(error);
	}
	if (!isDatabaseError(error)) {
		return String(error);
	}
	const { name, code, meta } = error;
	const cause = meta?.driverAdapterError?.cause ?? error.cause ?? {};
	return [name, code, cause.originalCode, brokenRule(cause), meta?.modelName]
		.filter(Boolean)
		.join(' ');
}

/** The lines of the code that led to the error, without its text. */
export function placeOf(error: unknown): string | undefined {
	if (!(error instanceof Error) || !error.stack) {
		return undefined;
	}
	const end = error.stack.indexOf(error.message) + error.message.length;
	return error.stack.includes(error.message) ? error.stack.slice(end).trim() : undefined;
}
