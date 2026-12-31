import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const EXCLUSION_VIOLATION = '23P01';
/** Only a zero byte does it: every other letter comes from the request in the right encoding. */
const CHARACTER_NOT_IN_REPERTOIRE = '22021';

interface DatabaseRefusal {
	status: HttpStatus;
	message: string;
}

/** The code of PostgreSQL itself: Prisma has one common code for all errors that it does not name. */
function postgresCode({ meta }: Prisma.PrismaClientKnownRequestError): unknown {
	const adapterError = meta?.['driverAdapterError'] as
		| { cause?: { originalCode?: unknown } }
		| undefined;
	return adapterError?.cause?.originalCode;
}

function refusalOfPostgres(code: unknown): DatabaseRefusal | undefined {
	switch (code) {
		case EXCLUSION_VIOLATION:
			return { status: HttpStatus.CONFLICT, message: 'Selected dates are not available' };
		case CHARACTER_NOT_IN_REPERTOIRE:
			return { status: HttpStatus.BAD_REQUEST, message: 'Text cannot contain a zero byte' };
		default:
			return undefined;
	}
}

/**
 * The answer when a rule of the database stopped what the checks of the API let through, for example
 * because two requests came at once. Nothing for every other error: that one is a fault of ours.
 */
export function databaseRefusal(err: unknown): DatabaseRefusal | undefined {
	if (!(err instanceof Prisma.PrismaClientKnownRequestError)) {
		return undefined;
	}
	switch (err.code) {
		case 'P2002':
			return { status: HttpStatus.CONFLICT, message: 'This record already exists' };
		case 'P2003':
			return { status: HttpStatus.CONFLICT, message: 'This record is connected to other records' };
		case 'P2025':
			return { status: HttpStatus.NOT_FOUND, message: 'Record not found' };
		default:
			return refusalOfPostgres(postgresCode(err));
	}
}
