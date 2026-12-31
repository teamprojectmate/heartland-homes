import { Prisma } from '@prisma/client';
import { databaseRefusal } from './database-refusal';

const prismaError = (code: string, originalCode?: string) =>
	new Prisma.PrismaClientKnownRequestError('Text with names of tables', {
		code,
		clientVersion: 'test',
		meta: { driverAdapterError: { cause: { originalCode } } },
	});

describe('databaseRefusal', () => {
	it.each([
		['a repeated value', prismaError('P2002'), 409],
		['a row in use', prismaError('P2003'), 409],
		['a missing row', prismaError('P2025'), 404],
		['taken dates', prismaError('P2039', '23P01'), 409],
		['a zero byte', prismaError('P2039', '22021'), 400],
		['a zero byte in a raw query', prismaError('P2010', '22021'), 400],
	])('answers %s', (_name, err, status) => {
		const refusal = databaseRefusal(err);
		expect(refusal?.status).toBe(status);
		expect(refusal?.message).not.toContain('tables');
	});

	it.each([
		['a broken CHECK', prismaError('P2039', '23514')],
		[
			'an error without details',
			new Prisma.PrismaClientKnownRequestError('x', { code: 'P2039', clientVersion: 'test' }),
		],
		['an ordinary error', new Error('x')],
		['not an error', null],
	])('leaves %s a fault of the server', (_name, err) => {
		expect(databaseRefusal(err)).toBeUndefined();
	});
});
