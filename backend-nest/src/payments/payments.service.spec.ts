import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DemoService } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutService } from './checkout.service';
import { SearchPaymentDto } from './dto/search-payment.dto';
import { PaymentRecordsService } from './payment-records.service';
import { PaymentsService } from './payments.service';
import { StripeGateway } from './stripe-gateway.service';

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

const configValues: Record<string, string> = {
	STRIPE_WEBHOOK_SECRET: 'whsec_test',
};

const mockConfigService = {
	get: jest.fn((key: string) => configValues[key]),
};

const mockStripe = { isConfigured: true, readEvent: jest.fn() };
const mockRecords = { paid: jest.fn() };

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
				{ provide: PaymentRecordsService, useValue: mockRecords },
				{ provide: StripeGateway, useValue: mockStripe },
				{ provide: ConfigService, useValue: mockConfigService },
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

	describe('handleStripeWebhook', () => {
		const payload = Buffer.from('{}');

		it('should throw BadRequestException on an invalid signature', async () => {
			mockStripe.readEvent.mockImplementation(() => {
				throw new Error('No signatures found');
			});

			await expect(service.handleStripeWebhook(payload, 'bad')).rejects.toThrow(
				BadRequestException,
			);
		});

		it('should ignore a completed session that is not paid yet', async () => {
			mockStripe.readEvent.mockReturnValue({
				type: 'checkout.session.completed',
				data: { object: { id: 'cs_1', payment_status: 'unpaid', metadata: { paymentId: '5' } } },
			});

			await service.handleStripeWebhook(payload, 'sig');

			expect(mockRecords.paid).not.toHaveBeenCalled();
		});

		it('should record the money of a paid session', async () => {
			mockStripe.readEvent.mockReturnValue({
				type: 'checkout.session.completed',
				data: { object: { id: 'cs_1', payment_status: 'paid', metadata: { paymentId: '5' } } },
			});

			await service.handleStripeWebhook(payload, 'sig');

			expect(mockRecords.paid).toHaveBeenCalledWith(5);
		});
	});
});
