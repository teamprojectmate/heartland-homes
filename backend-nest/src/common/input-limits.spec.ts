import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAccommodationDto } from '../accommodations/dto/create-accommodation.dto';
import { SearchAccommodationDto } from '../accommodations/dto/search-accommodation.dto';
import { UpdateAccommodationDto } from '../accommodations/dto/update-accommodation.dto';
import { LoginDto } from '../auth/dto/login.dto';
import { RegisterDto } from '../auth/dto/register.dto';
import { CreateBookingDto } from '../bookings/dto/create-booking.dto';
import { SearchBookingDto } from '../bookings/dto/search-booking.dto';
import { UpdateBookingDto } from '../bookings/dto/update-booking.dto';
import { CheckPaymentDto } from '../payments/dto/check-payment.dto';
import { CreatePaymentDto } from '../payments/dto/create-payment.dto';
import { SearchPaymentDto } from '../payments/dto/search-payment.dto';
import { UpdateUserDto } from '../users/dto/update-user.dto';
import { PaginationDto } from './dto/pagination.dto';
import { IdPipe } from './pipes/id.pipe';

type Dto = new () => object;

const read = (dto: Dto, plain: object) => plainToInstance(dto, plain) as Record<string, unknown>;
const refusedFields = async (dto: Dto, plain: object): Promise<string[]> =>
	(await validate(read(dto, plain))).map(({ property }) => property);

const MAX_ID = 2_147_483_647;
const LISTING = { name: 'A', type: 'HOUSE', city: 'B', dailyRate: 1, amenities: ['c'] };
const PERSON = { email: 'a@test.com', password: 'password', firstName: 'A', lastName: 'B' };
const STAY = { accommodationId: 1, checkInDate: '2027-04-01', checkOutDate: '2027-04-02' };
const text = (length: number) => 'ж'.repeat(length);
const emoji = (length: number) => '😀'.repeat(length);
const image = (length: number) => 'https://a.b/'.padEnd(length, 'c');
const email = (length: number) => {
	const domain = `${`${'d'.repeat(62)}.`.repeat(3)}com`;
	return `${'a'.repeat(length - domain.length - 1)}@${domain}`;
};
const list = (length: number) => Array.from({ length }, () => 'wifi');
const photos = (length: number) => Array.from({ length }, (_, index) => `https://a.b/${index}`);

describe('Limits of the input', () => {
	it.each<[Dto, object, string, unknown, unknown]>([
		[CreateAccommodationDto, LISTING, 'name', text(120), text(121)],
		[CreateAccommodationDto, LISTING, 'name', emoji(120), emoji(121)],
		[CreateAccommodationDto, LISTING, 'nameUk', text(120), text(121)],
		[CreateAccommodationDto, LISTING, 'city', text(100), text(101)],
		[CreateAccommodationDto, LISTING, 'location', text(200), text(201)],
		[CreateAccommodationDto, LISTING, 'locationUk', text(200), text(201)],
		[CreateAccommodationDto, LISTING, 'size', text(20), text(21)],
		[CreateAccommodationDto, LISTING, 'bedrooms', 50, 51],
		[CreateAccommodationDto, LISTING, 'bedrooms', 1, 0],
		[CreateAccommodationDto, LISTING, 'bedrooms', '2', 2.5],
		[CreateAccommodationDto, LISTING, 'maxGuests', 50, 51],
		[CreateAccommodationDto, LISTING, 'maxGuests', '1', 0],
		[CreateAccommodationDto, LISTING, 'maxGuests', '', 2.5],
		[CreateAccommodationDto, LISTING, 'amenities', list(30), list(31)],
		[CreateAccommodationDto, LISTING, 'amenities', [text(50)], [text(51)]],
		[CreateAccommodationDto, LISTING, 'amenities', ['a'], []],
		[CreateAccommodationDto, LISTING, 'image', image(2048), image(2049)],
		[CreateAccommodationDto, LISTING, 'images', photos(7), photos(8)],
		[CreateAccommodationDto, LISTING, 'images', [image(2048)], [image(2049)]],
		[CreateAccommodationDto, LISTING, 'images', [], null],
		[CreateAccommodationDto, LISTING, 'images', undefined, 'https://a.b/1'],
		[CreateAccommodationDto, LISTING, 'images', [' https://a.b/1 '], ['http://a.b/1']],
		[CreateAccommodationDto, LISTING, 'images', photos(2), ['https://a.b/1', ' https://a.b/1']],
		[CreateAccommodationDto, LISTING, 'images', photos(1), ['']],
		[CreateAccommodationDto, LISTING, 'images', photos(1), [1]],
		[CreateAccommodationDto, LISTING, 'images', photos(1), { 0: 'https://a.b/1' }],
		[CreateAccommodationDto, LISTING, 'description', text(1000), text(1001)],
		[CreateAccommodationDto, LISTING, 'description', null, ['a']],
		[CreateAccommodationDto, LISTING, 'descriptionUk', emoji(1000), emoji(1001)],
		[CreateAccommodationDto, LISTING, 'descriptionUk', '', 5],
		[CreateAccommodationDto, LISTING, 'latitude', 90, 90.01],
		[CreateAccommodationDto, LISTING, 'latitude', '-90', '-90.01'],
		[CreateAccommodationDto, LISTING, 'longitude', 180, 180.01],
		[CreateAccommodationDto, LISTING, 'longitude', '-180', '-180.01'],
		[CreateAccommodationDto, LISTING, 'latitude', ' 50.45 ', '12abc'],
		[CreateAccommodationDto, LISTING, 'longitude', '', 'Infinity'],
		[CreateAccommodationDto, LISTING, 'latitude', 0, true],
		[RegisterDto, PERSON, 'email', email(254), email(255)],
		[LoginDto, PERSON, 'email', email(254), email(255)],
		[RegisterDto, PERSON, 'firstName', text(100), text(101)],
		[RegisterDto, PERSON, 'lastName', text(100), text(101)],
		[RegisterDto, PERSON, 'password', 'x'.repeat(8), 'x'.repeat(7)],
		[RegisterDto, PERSON, 'password', emoji(18), emoji(19)],
		[UpdateUserDto, {}, 'firstName', text(100), text(101)],
		[UpdateUserDto, {}, 'lastName', text(100), text(101)],
		[SearchAccommodationDto, {}, 'city', text(100), text(101)],
		[SearchAccommodationDto, {}, 'guests', '50', '51'],
		[SearchAccommodationDto, {}, 'guests', '1', '0'],
		[SearchAccommodationDto, {}, 'bedrooms', '50', '51'],
		[SearchAccommodationDto, {}, 'bedrooms', '1', '0'],
		[SearchAccommodationDto, {}, 'amenities', list(10).join(), list(11).join()],
		[SearchAccommodationDto, {}, 'amenities', text(50), text(51)],
		[PaginationDto, {}, 'sort', text(50), text(51)],
		[PaginationDto, {}, 'page', '10000', '10001'],
		[PaginationDto, {}, 'page', '0', '-1'],
		[PaginationDto, {}, 'size', '100', '101'],
		[PaginationDto, {}, 'size', '1', '0'],
		[CreateBookingDto, STAY, 'accommodationId', MAX_ID, MAX_ID + 1],
		[CreateBookingDto, STAY, 'guests', 50, 51],
		[CreateBookingDto, STAY, 'guests', 1, 0],
		[CreateBookingDto, STAY, 'guests', undefined, null],
		[CreateBookingDto, STAY, 'guests', 2, 2.5],
		[CreateBookingDto, STAY, 'guests', 2, '2'],
		[UpdateBookingDto, {}, 'accommodationId', MAX_ID, MAX_ID + 1],
		[SearchBookingDto, {}, 'userId', `${MAX_ID}`, `${MAX_ID + 1}`],
		[SearchPaymentDto, {}, 'userId', `${MAX_ID}`, `${MAX_ID + 1}`],
		[CreatePaymentDto, {}, 'bookingId', MAX_ID, MAX_ID + 1],
		[CheckPaymentDto, {}, 'bookingId', 1, 0],
	])('%p %j: border of "%s"', async (dto, others, field, good, bad) => {
		expect(await refusedFields(dto, { ...others, [field]: good })).toEqual([]);
		expect(await refusedFields(dto, { ...others, [field]: bad })).toEqual([field]);
	});

	it('trims a text before it is measured', async () => {
		expect(
			await refusedFields(CreateAccommodationDto, { ...LISTING, city: `  ${text(100)} ` }),
		).toEqual([]);
	});

	it.each([
		[0, 0],
		['0', 0],
		['50.45', 50.45],
		['', null],
		['  ', null],
		[null, null],
		['12abc', '12abc'],
		[undefined, undefined],
	])('reads the latitude %j as %j', (value, expected) => {
		expect(read(CreateAccommodationDto, { latitude: value })['latitude']).toBe(expected);
	});
});

describe('null in a change', () => {
	it.each<[Dto, string]>([
		...['name', 'type', 'city', 'dailyRate', 'amenities', 'images'].map((field): [Dto, string] => [
			UpdateAccommodationDto,
			field,
		]),
		...['firstName', 'lastName'].map((field): [Dto, string] => [UpdateUserDto, field]),
		...['accommodationId', 'checkInDate', 'checkOutDate', 'status'].map((field): [Dto, string] => [
			UpdateBookingDto,
			field,
		]),
	])('%p: "%s" needs a value', async (dto, field) => {
		expect(await refusedFields(dto, { [field]: null })).toEqual([field]);
		expect(await refusedFields(dto, {})).toEqual([]);
	});
});

describe('IdPipe', () => {
	const pipe = (value: string) => new IdPipe().transform(value, { type: 'param' });

	it.each(['1', `${MAX_ID}`])('lets %s through', async (value) => {
		expect(await pipe(value)).toBe(Number(value));
	});

	it.each(['0', '-1', `${MAX_ID + 1}`, '9'.repeat(400), '1.5', 'abc', ''])(
		'refuses "%s"',
		async (value) => {
			await expect(pipe(value)).rejects.toMatchObject({ status: 400 });
		},
	);
});
