import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutService } from './checkout.service';
import { SearchPaymentDto } from './dto/search-payment.dto';
import { PaymentsService } from './payments.service';
import { SettlementService } from './settlement.service';
import { UnpaidBookingsService } from './unpaid-bookings.service';

const mockPrismaService = {
	payment: {
		findMany: jest.fn(),
		count: jest.fn(),
	},
};

describe('PaymentsService', () => {
	let service: PaymentsService;

	beforeEach(async () => {
		jest.clearAllMocks();

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				PaymentsService,
				{ provide: PrismaService, useValue: mockPrismaService },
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

			await service.findAll(dto, 1);

			expect(mockPrismaService.payment.findMany).toHaveBeenCalledWith(
				expect.objectContaining({ where: { status: 'PAID' } }),
			);
		});
	});
});
