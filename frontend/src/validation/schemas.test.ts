import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import {
	accommodationSchema,
	adminAccommodationSchema,
	bookingSchema,
	editMyAccommodationSchema,
	loginSchema,
	MAX_DAILY_RATE,
	profileSchema,
	registerSchema,
} from './schemas';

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
		password: '123456',
		confirmPassword: '123456',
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
		});
		expect(result.success).toBe(true);
	});

	it('fails when checkout is before checkin', () => {
		const result = bookingSchema.safeParse({
			checkInDate: '2026-04-05',
			checkOutDate: '2026-04-01',
		});
		expect(result.success).toBe(false);
	});

	it('fails with empty dates', () => {
		const result = bookingSchema.safeParse({ checkInDate: '', checkOutDate: '' });
		expect(result.success).toBe(false);
	});
});

describe('accommodationSchema', () => {
	const validData = {
		name: 'Cozy Apartment',
		type: 'APARTMENT',
		region: '',
		city: 'Kyiv',
		street: '',
		houseNumber: '',
		apartment: '',
		size: '',
		latitude: '',
		longitude: '',
		amenities: 'WiFi, Parking',
		dailyRate: '100',
		image: '',
	};

	it('passes with valid data', () => {
		const result = accommodationSchema.safeParse(validData);
		expect(result.success).toBe(true);
	});

	it('fails without name', () => {
		const result = accommodationSchema.safeParse({ ...validData, name: '' });
		expect(result.success).toBe(false);
	});

	it('fails without amenities', () => {
		const result = accommodationSchema.safeParse({ ...validData, amenities: '' });
		expect(result.success).toBe(false);
	});

	it('fails with zero daily rate', () => {
		const result = accommodationSchema.safeParse({ ...validData, dailyRate: '0' });
		expect(result.success).toBe(false);
	});

	it('fails with negative daily rate', () => {
		const result = accommodationSchema.safeParse({ ...validData, dailyRate: '-50' });
		expect(result.success).toBe(false);
	});

	it.each(['', 'https://example.com/a.jpg', ' HTTPS://example.com/a.jpg?w=1 '])(
		'accepts the picture address "%s"',
		(image) => {
			expect(accommodationSchema.safeParse({ ...validData, image }).success).toBe(true);
		},
	);

	it.each([
		'http://example.com/a.jpg',
		'example.com/a.jpg',
		'https://',
		'https:///a.jpg',
		'https://example.com/a b.jpg',
		'javascript:alert(1)//https://example.com',
	])('refuses the picture address "%s"', (image) => {
		expect(accommodationSchema.safeParse({ ...validData, image }).success).toBe(false);
	});
});

describe.each([
	['new', accommodationSchema],
	['own', editMyAccommodationSchema],
	['of the manager', adminAccommodationSchema],
])('price in the form: %s', (_, schema) => {
	const priceError = (dailyRate: string) =>
		schema.safeParse({ dailyRate }).error?.issues.find((issue) => issue.path[0] === 'dailyRate')
			?.message;

	it.each(['0.01', '199.99', '1500', '1500.50', '100000', '99999.99'])('takes %s', (price) => {
		expect(priceError(price)).toBeUndefined();
	});

	it.each([
		['', 'Required'],
		['0', 'Positive'],
		['-5', 'Positive'],
		['abc', 'Positive'],
		['100000.01', 'Max'],
		['1e400', 'Max'],
		['199.999', 'Decimals'],
		['1e-7', 'Decimals'],
	])('refuses "%s": %s', (price, reason) => {
		const message = priceError(price) ?? '';
		expect(message).toBe(`validation.dailyRate${reason}`);
		for (const lng of ['en', 'uk']) {
			expect(i18n.exists(message, { lng, fallbackLng: [] })).toBe(true);
		}
	});
});

it('the highest price is the one of the API', () => {
	const code = readFileSync('../backend-nest/src/common/money.ts', 'utf8');
	expect(code).toContain(
		`MAX_DAILY_RATE = ${MAX_DAILY_RATE.toLocaleString('en').replace(',', '_')};`,
	);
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
