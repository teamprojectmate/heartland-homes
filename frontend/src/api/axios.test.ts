import { expect, it } from 'vitest';
import api from './axios';

it('asks for the API on the address of the site', () => {
	expect(api.getUri({ url: '/bookings/my' })).toBe('/api/bookings/my');
});
