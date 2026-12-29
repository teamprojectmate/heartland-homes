import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { DemoService } from '../demo/demo.service';
import { UnpaidBookingsService } from '../payments/unpaid-bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

const mockPrismaService = {
	user: {
		findUnique: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
	},
	booking: {
		count: jest.fn(),
	},
	$queryRaw: jest.fn(),
	$transaction: jest.fn(),
};

const MANAGER_ID = 1;
const CUSTOMER = { id: 5, email: 'c@test.com', role: 'CUSTOMER' };

// The rules of the demo are tested on the real database
const mockDemoService = {
	checkOwnProfile: jest.fn(),
	checkManagingUsers: jest.fn(),
	checkManagedUser: jest.fn(),
};

const mockUnpaidService = { releaseForRead: jest.fn(), releaseForChange: jest.fn() };

describe('UsersService', () => {
	let service: UsersService;

	beforeEach(async () => {
		jest.clearAllMocks();
		// Interactive transaction: run the callback with the same mock client
		mockPrismaService.$transaction.mockImplementation(
			(callback: (tx: typeof mockPrismaService) => unknown) => callback(mockPrismaService),
		);

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				UsersService,
				{ provide: PrismaService, useValue: mockPrismaService },
				{ provide: DemoService, useValue: mockDemoService },
				{ provide: UnpaidBookingsService, useValue: mockUnpaidService },
			],
		}).compile();

		service = module.get(UsersService);
	});

	describe('updateRole', () => {
		it('should not let a manager change their own role', async () => {
			await expect(service.updateRole(MANAGER_ID, 'CUSTOMER', MANAGER_ID)).rejects.toThrow(
				BadRequestException,
			);
			expect(mockPrismaService.user.update).not.toHaveBeenCalled();
		});

		it('should change the role of another user', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue(CUSTOMER);
			mockPrismaService.user.update.mockResolvedValue({ ...CUSTOMER, role: 'MANAGER' });

			await service.updateRole(CUSTOMER.id, 'MANAGER', MANAGER_ID);

			expect(mockPrismaService.user.update).toHaveBeenCalledWith(
				expect.objectContaining({ where: { id: CUSTOMER.id }, data: { role: 'MANAGER' } }),
			);
		});
	});

	describe('remove', () => {
		it('should not let a manager delete themselves', async () => {
			await expect(service.remove(MANAGER_ID, MANAGER_ID)).rejects.toThrow(BadRequestException);
		});

		it('should lock the accommodations before it counts their bookings', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue(CUSTOMER);
			mockPrismaService.booking.count.mockResolvedValue(1);

			await expect(service.remove(CUSTOMER.id, MANAGER_ID)).rejects.toThrow(ConflictException);

			const [lock] = mockPrismaService.$queryRaw.mock.invocationCallOrder;
			const [count] = mockPrismaService.booking.count.mock.invocationCallOrder;
			expect(lock).toBeLessThan(count ?? 0);
			expect(mockPrismaService.user.delete).not.toHaveBeenCalled();
		});

		it('should delete a user without bookings', async () => {
			mockPrismaService.user.findUnique.mockResolvedValue(CUSTOMER);
			mockPrismaService.booking.count.mockResolvedValue(0);

			await expect(service.remove(CUSTOMER.id, MANAGER_ID)).resolves.toEqual({
				message: 'User deleted',
			});
		});
	});
});
