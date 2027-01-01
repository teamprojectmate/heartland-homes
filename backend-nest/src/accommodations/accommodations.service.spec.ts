import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { DemoService } from '../demo/demo.service';
import { UnpaidBookingsService } from '../payments/unpaid-bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import { AccommodationsService } from './accommodations.service';

const mockPrismaService = {
	accommodation: {
		findUnique: jest.fn(),
		findMany: jest.fn(),
		create: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		count: jest.fn(),
	},
	booking: {
		count: jest.fn(),
	},
	$queryRaw: jest.fn(),
	$transaction: jest.fn(),
};

const mockAccommodation = {
	id: 1,
	name: 'Mountain Cabin',
	nameUk: null,
	type: 'HOUSE' as const,
	status: 'PERMITTED' as const,
	city: 'Lviv',
	location: '123 Main St',
	locationUk: null,
	latitude: 49.84,
	longitude: 24.03,
	size: '80m2',
	bedrooms: 3,
	dailyRate: 150,
	amenities: ['wifi', 'parking'],
	image: null,
	userId: 10,
	createdAt: new Date(),
	updatedAt: new Date(),
	user: { id: 10, firstName: 'Jane', lastName: 'Smith' },
};

const SEEN_AT = mockAccommodation.updatedAt.toISOString();

// The rules of the demo are tested on the real database
const mockDemoService = {
	checkListingChange: jest.fn(),
	checkListingStatus: jest.fn(),
};

const mockUnpaidService = { releaseForRead: jest.fn(), releaseForChange: jest.fn() };

describe('AccommodationsService', () => {
	let service: AccommodationsService;

	beforeEach(async () => {
		jest.clearAllMocks();
		// Interactive transaction: run the callback with the same mock client
		mockPrismaService.$transaction.mockImplementation(
			(callback: (tx: typeof mockPrismaService) => unknown) => callback(mockPrismaService),
		);

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				AccommodationsService,
				{ provide: PrismaService, useValue: mockPrismaService },
				{ provide: DemoService, useValue: mockDemoService },
				{ provide: UnpaidBookingsService, useValue: mockUnpaidService },
			],
		}).compile();

		service = module.get<AccommodationsService>(AccommodationsService);
	});

	describe('findOne', () => {
		it('should return accommodation when found', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);

			const result = await service.findOne(1);

			expect(result).toEqual(mockAccommodation);
			expect(mockPrismaService.accommodation.findUnique).toHaveBeenCalledWith(
				expect.objectContaining({ where: { id: 1, status: 'PERMITTED' } }),
			);
		});

		it('should throw NotFoundException when accommodation is not found', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(null);

			await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
			await expect(service.findOne(999)).rejects.toThrow('Accommodation not found');
		});
	});

	describe('update', () => {
		it('should throw ForbiddenException when user is not owner and not MANAGER', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);

			await expect(service.update(1, { name: 'Updated' }, 999, 'CUSTOMER')).rejects.toThrow(
				ForbiddenException,
			);
			await expect(service.update(1, { name: 'Updated' }, 999, 'CUSTOMER')).rejects.toThrow(
				'You can only edit your own accommodations',
			);
		});

		it('should send an owner-edited accommodation back to moderation', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);
			const updated = { ...mockAccommodation, name: 'Updated Cabin' };
			mockPrismaService.accommodation.update.mockResolvedValue(updated);

			const result = await service.update(
				1,
				{ name: 'Updated Cabin' },
				mockAccommodation.userId,
				'CUSTOMER',
			);

			expect(result.name).toBe('Updated Cabin');
			expect(mockPrismaService.accommodation.update).toHaveBeenCalledWith({
				where: { id: 1 },
				data: { name: 'Updated Cabin', status: 'REQUIRES_VERIFICATION' },
			});
		});

		it('should allow MANAGER to update any accommodation without changing its status', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);
			mockPrismaService.accommodation.update.mockResolvedValue(mockAccommodation);

			const result = await service.update(1, { name: 'Updated' }, 999, 'MANAGER');

			expect(result).toEqual(mockAccommodation);
			expect(mockPrismaService.accommodation.update).toHaveBeenCalledWith({
				where: { id: 1 },
				data: { name: 'Updated' },
			});
		});
	});

	describe('updateStatus', () => {
		it('should update accommodation status successfully', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);
			const updated = { ...mockAccommodation, status: 'REJECTED' as const };
			mockPrismaService.accommodation.update.mockResolvedValue(updated);

			const result = await service.updateStatus(
				1,
				{ status: 'REJECTED', updatedAt: SEEN_AT },
				100,
				'MANAGER',
			);

			expect(result.status).toBe('REJECTED');
			expect(mockPrismaService.accommodation.update).toHaveBeenCalledWith({
				where: { id: 1 },
				data: { status: 'REJECTED' },
			});
		});

		it('should throw NotFoundException when accommodation does not exist', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(null);

			await expect(
				service.updateStatus(999, { status: 'PERMITTED', updatedAt: SEEN_AT }, 100, 'MANAGER'),
			).rejects.toThrow(NotFoundException);
		});
	});

	describe('remove', () => {
		it('should let the owner delete their accommodation', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);
			mockPrismaService.booking.count.mockResolvedValue(0);

			await expect(service.remove(1, mockAccommodation.userId, 'CUSTOMER')).resolves.toEqual({
				message: 'Accommodation deleted',
			});
		});

		it('should forbid deleting another owner accommodation', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);

			await expect(service.remove(1, 999, 'CUSTOMER')).rejects.toThrow(ForbiddenException);
			expect(mockPrismaService.accommodation.delete).not.toHaveBeenCalled();
		});

		it('should lock the accommodation before it counts the bookings', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);
			mockPrismaService.booking.count.mockResolvedValue(2);

			await expect(service.remove(1, 999, 'MANAGER')).rejects.toThrow(ConflictException);

			const [lock] = mockPrismaService.$queryRaw.mock.invocationCallOrder;
			const [count] = mockPrismaService.booking.count.mock.invocationCallOrder;
			expect(lock).toBeLessThan(count ?? 0);
			expect(mockPrismaService.accommodation.delete).not.toHaveBeenCalled();
		});

		it('should delete accommodation and return success message', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(mockAccommodation);
			mockPrismaService.booking.count.mockResolvedValue(0);
			mockPrismaService.accommodation.delete.mockResolvedValue(mockAccommodation);

			const result = await service.remove(1, 999, 'MANAGER');

			expect(result).toEqual({ message: 'Accommodation deleted' });
			expect(mockPrismaService.accommodation.delete).toHaveBeenCalledWith({
				where: { id: 1 },
			});
		});

		it('should throw NotFoundException when accommodation does not exist', async () => {
			mockPrismaService.accommodation.findUnique.mockResolvedValue(null);

			await expect(service.remove(999, 999, 'MANAGER')).rejects.toThrow(NotFoundException);
		});
	});
});
