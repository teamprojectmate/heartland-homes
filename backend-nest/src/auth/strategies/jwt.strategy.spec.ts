import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ACCESS_TOKEN_TYPE } from '../auth.constants';
import type { SessionsService } from '../sessions.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
	const configService = {
		getOrThrow: jest.fn().mockReturnValue('test-jwt-secret'),
	} as unknown as ConfigService;
	const person = { sub: 1, email: 'a@test.com', role: 'MANAGER' };
	const findPerson = jest.fn();
	const strategy = new JwtStrategy(configService, { findPerson } as unknown as SessionsService);

	beforeEach(() => {
		findPerson.mockReset().mockResolvedValue(person);
	});

	it('returns the person of the open session', async () => {
		await expect(
			strategy.validate({ sub: 1, sid: 5, tokenType: ACCESS_TOKEN_TYPE }),
		).resolves.toEqual(person);
		expect(findPerson).toHaveBeenCalledWith(5, 1);
	});

	it('refuses a token when its session is not open', async () => {
		findPerson.mockResolvedValue(undefined);
		await expect(
			strategy.validate({ sub: 1, sid: 5, tokenType: ACCESS_TOKEN_TYPE }),
		).rejects.toThrow(UnauthorizedException);
	});

	it.each<[string, object]>([
		['a refresh token of the previous version', { sub: 1, sid: 5, tokenType: 'refresh' }],
		['an access token of the previous version', { sub: 1, email: 'a@test.com', role: 'MANAGER' }],
		['a token without a session', { sub: 1, tokenType: ACCESS_TOKEN_TYPE }],
		['a token without a person', { sid: 5, tokenType: ACCESS_TOKEN_TYPE }],
	])('does not even look for %s', async (_case, payload) => {
		await expect(strategy.validate(payload)).rejects.toThrow(UnauthorizedException);
		expect(findPerson).not.toHaveBeenCalled();
	});
});
