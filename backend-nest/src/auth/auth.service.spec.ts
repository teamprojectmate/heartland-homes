import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { DemoService } from '../demo/demo.service';
import { DemoRestoreService } from '../demo/demo-restore.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { SessionsService } from './sessions.service';

jest.mock('bcrypt', () => ({
	hash: jest.fn(),
	compare: jest.fn(),
}));

const mockedBcrypt = jest.mocked(bcrypt);

const mockPrismaService = {
	user: {
		findUnique: jest.fn(),
		create: jest.fn(),
	},
};
const mockJwtService = { sign: jest.fn() };
const mockSessions = { open: jest.fn(), close: jest.fn(), findByKey: jest.fn() };
const mockDemo = { findAccount: jest.fn() };

const PROFILE = {
	id: 1,
	email: 'john@test.com',
	firstName: 'John',
	lastName: 'Doe',
	role: 'CUSTOMER',
	isDemo: false,
	createdAt: new Date(),
};
const TOKEN_PAYLOAD = { sub: 1, sid: 5, tokenType: 'access' };
const SIGNED_IN = { token: 'mock-jwt-token', user: PROFILE };

describe('AuthService', () => {
	let service: AuthService;

	beforeEach(async () => {
		jest.resetAllMocks();
		mockJwtService.sign.mockReturnValue('mock-jwt-token');
		mockSessions.open.mockResolvedValue({ id: 5, key: 'new-key' });

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				AuthService,
				{ provide: PrismaService, useValue: mockPrismaService },
				{ provide: JwtService, useValue: mockJwtService },
				{ provide: SessionsService, useValue: mockSessions },
				{ provide: DemoService, useValue: mockDemo },
				{ provide: DemoRestoreService, useValue: { restoreOncePerDay: jest.fn() } },
			],
		}).compile();

		service = module.get<AuthService>(AuthService);
	});

	describe('register', () => {
		const registerDto = {
			email: 'john@test.com',
			password: 'password123',
			firstName: 'John',
			lastName: 'Doe',
		};

		it('should throw ConflictException when email already exists', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue(PROFILE);

			await expect(service.register(registerDto)).rejects.toThrow(
				new ConflictException('Email already registered'),
			);
		});

		it('should save the hash of the password and open no session', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue(null);
			mockedBcrypt.hash.mockResolvedValue('hashed-password' as never);
			mockPrismaService.user.create.mockResolvedValue(PROFILE);

			await expect(service.register(registerDto)).resolves.toEqual(PROFILE);

			expect(mockedBcrypt.hash).toHaveBeenCalledWith('password123', 10);
			expect(mockPrismaService.user.create).toHaveBeenCalledWith(
				expect.objectContaining({ data: { ...registerDto, password: 'hashed-password' } }),
			);
			expect(mockSessions.open).not.toHaveBeenCalled();
		});
	});

	describe('login', () => {
		const loginDto = { email: 'john@test.com', password: 'password123' };

		it('should compare a password also when the email is unknown', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue(null);
			// Even if somebody finds the password of that ready hash
			mockedBcrypt.compare.mockResolvedValue(true as never);

			await expect(service.login(loginDto)).rejects.toThrow(
				new UnauthorizedException('Invalid credentials'),
			);
			// The cost of the hash decides the time, so it has to be the same as for real passwords
			expect(mockedBcrypt.compare).toHaveBeenCalledWith(
				'password123',
				expect.stringMatching(/^\$2b\$10\$[./A-Za-z0-9]{53}$/),
			);
		});

		it('should refuse a wrong password and leave the previous session', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue({ ...PROFILE, password: 'hash' });
			mockedBcrypt.compare.mockResolvedValue(false as never);

			await expect(service.login(loginDto, 'old-key')).rejects.toThrow(
				new UnauthorizedException('Invalid credentials'),
			);
			expect(mockSessions.close).not.toHaveBeenCalled();
			expect(mockSessions.open).not.toHaveBeenCalled();
		});

		it('should open a session instead of the previous one, and not show the password', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue({ ...PROFILE, password: 'hash' });
			mockedBcrypt.compare.mockResolvedValue(true as never);

			await expect(service.login(loginDto, 'old-key')).resolves.toEqual({
				...SIGNED_IN,
				sessionKey: 'new-key',
			});
			expect(mockedBcrypt.compare).toHaveBeenCalledWith('password123', 'hash');
			expect(mockSessions.close).toHaveBeenCalledWith('old-key');
			expect(mockJwtService.sign).toHaveBeenCalledWith(TOKEN_PAYLOAD);
		});
	});

	it('demo: ends the previous session of the browser', async () => {
		mockDemo.findAccount.mockResolvedValue(PROFILE);

		await service.demoLogin('CUSTOMER', 'old-key');

		expect(mockSessions.close).toHaveBeenCalledWith('old-key');
	});

	describe('refresh', () => {
		it('should give a token of the same session', async () => {
			mockSessions.findByKey.mockResolvedValue({ id: 5, user: PROFILE });

			await expect(service.refresh('key')).resolves.toEqual(SIGNED_IN);
			expect(mockJwtService.sign).toHaveBeenCalledWith(TOKEN_PAYLOAD);
			expect(mockSessions.open).not.toHaveBeenCalled();
		});

		it.each([undefined, 'unknown-key'])('should refuse the key %s', async (key) => {
			mockSessions.findByKey.mockResolvedValue(undefined);

			await expect(service.refresh(key)).rejects.toThrow(UnauthorizedException);
		});
	});
});
