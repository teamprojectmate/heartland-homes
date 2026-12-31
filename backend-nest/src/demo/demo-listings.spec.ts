import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { seedListings } from '../../prisma/seed-listings';
import { CreateAccommodationDto } from '../accommodations/dto/create-accommodation.dto';
import { PRACTICE_LISTING } from './practice-rows';

const listings = [...seedListings, PRACTICE_LISTING];
/** `photo-…` of Unsplash or the name of the file of Wikimedia, without the parameters. */
const fileOf = (address: string): string => new URL(address).pathname;

it.each(listings)('$name passes the rules of the API and has both texts', (listing) => {
	const dto = plainToInstance(CreateAccommodationDto, listing);

	expect(validateSync(dto)).toEqual([]);
	expect(listing.description).toMatch(/^An? .+\.$/);
	expect(listing.descriptionUk).toMatch(/^[А-ЯІЇЄҐ].+\.$/);
	expect(listing.images).toHaveLength(4);
});

it('no photo stands twice', () => {
	const files = listings.flatMap(({ image, images }) => [image, ...images]).map(fileOf);

	expect(files).toHaveLength(120);
	expect(new Set(files).size).toBe(120);
});

it('the added photos keep the mark that Unsplash requires in the address', () => {
	for (const address of listings.flatMap(({ images }) => images)) {
		expect(address).toMatch(/^https:\/\/images\.unsplash\.com\/photo-[\w-]+\?ixid=\w+&.*&w=800$/);
	}
});

it.each([
	[['Shelter'], 12],
	[['Generator'], 9],
	[['Kitchen'], 16],
	[['Parking'], 7],
	[['Shelter', 'Parking'], 1],
	[['Generator', 'Parking'], 4],
])('%j: %i of the seeded listings', (amenities, count) => {
	const found = seedListings.filter((l) => amenities.every((name) => l.amenities.includes(name)));

	expect(found).toHaveLength(count);
});
