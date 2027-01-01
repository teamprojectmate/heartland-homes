import { describe, expect, it } from 'vitest';
import { INPUT_LIMITS as API_LIMITS } from '../../../backend-nest/src/common/input-limits';
import i18n from '../i18n';
import { INPUT_LIMITS } from './limits';
import { bookingSchema, loginSchema, profileSchema, registerSchema } from './schemas';

describe('loginSchema', () => {
	it('passes with valid data', () => {
		const result = loginSchema.safeParse({ email: 'test@test.com', password: '123456' });
		expect(result.success).toBe(true);
	});

	it('fails with empty email', () => {
		const result = loginSchema.safeParse({ email: '', password: '123456' });
		expect(result.success).toBe(false);
	});

	it('fails with invalid email', () => {
		const result = loginSchema.safeParse({ email: 'not-email', password: '123456' });
		expect(result.success).toBe(false);
	});

	it('fails with short password', () => {
		const result = loginSchema.safeParse({ email: 'test@test.com', password: '123' });
		expect(result.success).toBe(false);
	});
});

describe('registerSchema', () => {
	const validData = {
		firstName: 'John',
		lastName: 'Doe',
		email: 'john@test.com',
		password: '12345678',
		confirmPassword: '12345678',
	};

	it('passes with valid data', () => {
		const result = registerSchema.safeParse(validData);
		expect(result.success).toBe(true);
	});

	it('fails when passwords do not match', () => {
		const result = registerSchema.safeParse({ ...validData, confirmPassword: 'different' });
		expect(result.success).toBe(false);
		if (!result.success) {
			expect(result.error.issues[0].message).toBe('validation.passwordsNoMatch');
		}
	});

	it('fails with short first name', () => {
		const result = registerSchema.safeParse({ ...validData, firstName: 'A' });
		expect(result.success).toBe(false);
	});
});

describe('bookingSchema', () => {
	it('passes with valid dates', () => {
		const result = bookingSchema.safeParse({
			checkInDate: '2026-04-01',
			checkOutDate: '2026-04-05',
			guests: 1,
		});
		expect(result.success).toBe(true);
	});

	it('fails when checkout is before checkin', () => {
		const result = bookingSchema.safeParse({
			checkInDate: '2026-04-05',
			checkOutDate: '2026-04-01',
			guests: 1,
		});
		expect(result.success).toBe(false);
	});

	it('fails with empty dates', () => {
		const result = bookingSchema.safeParse({ checkInDate: '', checkOutDate: '', guests: 1 });
		expect(result.success).toBe(false);
	});
});

it('the other limits are those of the API', () => {
	expect(API_LIMITS).toMatchObject(INPUT_LIMITS);
});

const PERSON = {
	firstName: 'John',
	lastName: 'Doe',
	email: 'john@test.com',
	password: '12345678',
	confirmPassword: '12345678',
};
const text = (length: number) => 'ж'.repeat(length);
const emoji = (length: number) => '😀'.repeat(length);
const email = (length: number) => {
	const domain = `${`${'d'.repeat(62)}.`.repeat(3)}com`;
	return `${'a'.repeat(length - domain.length - 1)}@${domain}`;
};
const password = (value: string) => ({ password: value, confirmPassword: value });

type Form = { safeParse: (value: unknown) => { error?: { issues: { message: string }[] } } };
type Row = [string, Form[], object, object, object];

describe('limits in the forms', () => {
	it.each<Row>([
		[
			'emailMax',
			[registerSchema, loginSchema],
			PERSON,
			{ email: email(254) },
			{ email: email(255) },
		],
		[
			'personNameMax',
			[registerSchema, profileSchema],
			PERSON,
			{ firstName: text(100) },
			{ firstName: text(101) },
		],
		[
			'personNameMax',
			[registerSchema, profileSchema],
			PERSON,
			{ lastName: emoji(100) },
			{ lastName: emoji(101) },
		],
		['passwordNewMin', [registerSchema], PERSON, password('12345678'), password('1234567')],
		['passwordNewMin', [registerSchema], PERSON, password(emoji(8)), password(emoji(7))],
		['passwordBytes', [registerSchema], PERSON, password(text(36)), password(`${text(36)}a`)],
	])('%s', (reason, forms, others, good, bad) => {
		for (const form of forms) {
			expect(form.safeParse({ ...others, ...good }).error).toBeUndefined();
			const messages = form.safeParse({ ...others, ...bad }).error?.issues.map((i) => i.message);
			expect(messages).toEqual([`validation.${reason}`]);
		}
		for (const lng of ['en', 'uk']) {
			expect(i18n.exists(`validation.${reason}`, { lng, fallbackLng: [] })).toBe(true);
		}
	});

	it('an old password of 6 letters still signs in', () => {
		expect(loginSchema.safeParse({ ...PERSON, password: '123456' }).success).toBe(true);
	});
});

describe('profileSchema', () => {
	it('passes with valid data', () => {
		const result = profileSchema.safeParse({
			email: 'test@test.com',
			firstName: 'John',
			lastName: 'Doe',
		});
		expect(result.success).toBe(true);
	});

	it('fails with invalid email', () => {
		const result = profileSchema.safeParse({
			email: 'bad',
			firstName: 'John',
			lastName: 'Doe',
		});
		expect(result.success).toBe(false);
	});
});
