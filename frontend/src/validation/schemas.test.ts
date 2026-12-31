import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INPUT_LIMITS as API_LIMITS } from '../../../backend-nest/src/common/input-limits';
import i18n from '../i18n';
import { INPUT_LIMITS } from './limits';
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

it('the other limits are those of the API', () => {
	expect(API_LIMITS).toMatchObject(INPUT_LIMITS);
});

const LISTING = {
	name: 'House',
	type: 'HOUSE',
	region: '',
	city: 'Kyiv',
	street: '',
	houseNumber: '',
	apartment: '',
	location: '',
	size: '',
	latitude: '',
	longitude: '',
	amenities: 'wifi',
	dailyRate: '100',
	image: '',
};
const PERSON = {
	firstName: 'John',
	lastName: 'Doe',
	email: 'john@test.com',
	password: '12345678',
	confirmPassword: '12345678',
};
const text = (length: number) => 'ж'.repeat(length);
const emoji = (length: number) => '😀'.repeat(length);
const list = (length: number) => Array(length).fill('wifi').join(', ');
const email = (length: number) => {
	const domain = `${`${'d'.repeat(62)}.`.repeat(3)}com`;
	return `${'a'.repeat(length - domain.length - 1)}@${domain}`;
};
const LISTING_FORMS = [accommodationSchema, editMyAccommodationSchema, adminAccommodationSchema];
const password = (value: string) => ({ password: value, confirmPassword: value });

type Form = { safeParse: (value: unknown) => { error?: { issues: { message: string }[] } } };
type Row = [string, Form[], object, object, object];

describe('limits in the forms', () => {
	it.each<Row>([
		['nameMax', LISTING_FORMS, LISTING, { name: text(120) }, { name: text(121) }],
		['nameMax', LISTING_FORMS, LISTING, { name: emoji(120) }, { name: emoji(121) }],
		['nameMax', LISTING_FORMS, LISTING, { name: '❤️'.repeat(120) }, { name: '❤️'.repeat(121) }],
		['nameRequired', LISTING_FORMS, LISTING, { name: ' a ' }, { name: '   ' }],
		['cityMax', LISTING_FORMS, LISTING, { city: ` ${text(100)} ` }, { city: text(101) }],
		['sizeMax', LISTING_FORMS, LISTING, { size: text(20) }, { size: text(21) }],
		['amenitiesMax', LISTING_FORMS, LISTING, { amenities: list(30) }, { amenities: list(31) }],
		[
			'amenityMax',
			LISTING_FORMS,
			LISTING,
			{ amenities: `a, ${text(50)}` },
			{ amenities: `a, ${text(51)}` },
		],
		['amenitiesRequired', LISTING_FORMS, LISTING, { amenities: ',a,' }, { amenities: ' , ,' }],
		[
			'imageMax',
			LISTING_FORMS,
			LISTING,
			{ image: 'https://a.b/'.padEnd(2048, 'c') },
			{ image: 'https://a.b/'.padEnd(2049, 'c') },
		],
		['latitudeRange', LISTING_FORMS, LISTING, { latitude: '-90' }, { latitude: '90.01' }],
		['latitudeRange', LISTING_FORMS, LISTING, { latitude: '' }, { latitude: '12abc' }],
		['longitudeRange', LISTING_FORMS, LISTING, { longitude: '180' }, { longitude: '-180.01' }],
		['longitudeRange', LISTING_FORMS, LISTING, { longitude: '0' }, { longitude: 'Infinity' }],
		// The API gets the address in one piece: «м. Kyiv, вул. …» adds 14 letters
		['addressMax', [accommodationSchema], LISTING, { street: text(186) }, { street: text(187) }],
		[
			'addressMax',
			[editMyAccommodationSchema],
			LISTING,
			{ location: text(186) },
			{ location: text(187) },
		],
		[
			'addressMax',
			[adminAccommodationSchema],
			LISTING,
			{ location: text(200) },
			{ location: text(201) },
		],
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
