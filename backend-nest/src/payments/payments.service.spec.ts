import { ForbiddenException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { DemoService } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutService } from './checkout.service';
import { SearchPaymentDto } from './dto/search-payment.dto';
import { PaymentsService } from './payments.service';
import { SettlementService } from './settlement.service';
import { UnpaidBookingsService } from './unpaid-bookings.service';

const mockPrismaService = {
	payment: {
		findUnique: jest.fn(),
		findMany: jest.fn(),
		count: jest.fn(),
		update: jest.fn(),
	},
	$queryRaw: jest.fn(),
	$transaction: jest.fn(),
};

// The rules of the demo are tested on the real database
const mockDemoService = {
	checkPaymentCancel: jest.fn(),
};

describe('PaymentsService', () => {
	let service: PaymentsService;

	beforeEach(async () => {
		jest.clearAllMocks();
		// Interactive transaction: run the callback with the same mock client
		mockPrismaService.$transaction.mockImplementation(
			(callback: (tx: typeof mockPrismaService) => unknown) => callback(mockPrismaService),
		);
		mockPrismaService.$queryRaw.mockResolvedValue([{ id: 1 }]);

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				PaymentsService,
				{ provide: PrismaService, useValue: mockPrismaService },
				{ provide: DemoService, useValue: mockDemoService },
				{ provide: CheckoutService, useValue: {} },
				{ provide: SettlementService, useValue: {} },
				{ provide: UnpaidBookingsService, useValue: { releaseForManager: jest.fn() } },
			],
		}).compile();

		service = module.get(PaymentsService);
	});

	describe('findAll', () => {
		it('should filter payments by status', async () => {
			mockPrismaService.payment.findMany.mockResolvedValue([]);
			mockPrismaService.payment.count.mockResolvedValue(0);
			const dto = Object.assign(new SearchPaymentDto(), { status: 'PAID' as const });

			await service.findAll(dto);

			expect(mockPrismaService.payment.findMany).toHaveBeenCalledWith(
				expect.objectContaining({ where: { status: 'PAID' } }),
			);
		});
	});

	describe('cancel', () => {
		const pendingPayment = { id: 5, status: 'PENDING', booking: { userId: 100 } };

		it('should forbid canceling another user payment', async () => {
			mockPrismaService.payment.findUnique.mockResolvedValue(pendingPayment);

			await expect(service.cancel(5, 999, 'CUSTOMER')).rejects.toThrow(ForbiddenException);
			expect(mockPrismaService.payment.update).not.toHaveBeenCalled();
		});

		it('should let the owner cancel a pending payment', async () => {
			mockPrismaService.payment.findUnique.mockResolvedValue(pendingPayment);
			mockPrismaService.payment.update.mockResolvedValue({ ...pendingPayment, status: 'CANCELED' });

			await service.cancel(5, 100, 'CUSTOMER');

			expect(mockPrismaService.payment.update).toHaveBeenCalledWith({
				where: { id: 5 },
				data: { status: 'CANCELED' },
			});
		});

		it('should let a MANAGER cancel any pending payment', async () => {
			mockPrismaService.payment.findUnique.mockResolvedValue(pendingPayment);
			mockPrismaService.payment.update.mockResolvedValue({ ...pendingPayment, status: 'CANCELED' });

			await expect(service.cancel(5, 1, 'MANAGER')).resolves.toBeDefined();
		});

		it('should not cancel a paid payment', async () => {
			mockPrismaService.payment.findUnique.mockResolvedValue({ ...pendingPayment, status: 'PAID' });

			await expect(service.cancel(5, 100, 'CUSTOMER')).rejects.toThrow(
				'Cannot cancel a paid payment',
			);
		});
	});
});
