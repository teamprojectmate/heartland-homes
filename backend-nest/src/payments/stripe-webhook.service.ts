import {
	BadRequestException,
	Injectable,
	Logger,
	ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Stripe from 'stripe';
import { SettlementService } from './settlement.service';
import { StripeGateway } from './stripe-gateway.service';

/** Passes an event of Stripe to the right work. An error here makes Stripe send it again. */
@Injectable()
export class StripeWebhookService {
	private readonly logger = new Logger(StripeWebhookService.name);

	constructor(
		private configService: ConfigService,
		private stripe: StripeGateway,
		private settlement: SettlementService,
	) {}

	async handle(payload: Buffer, signature: string): Promise<void> {
		const event = this.readEvent(payload, signature);

		switch (event.type) {
			case 'checkout.session.completed':
				await this.settlement.pageReported(event.data.object.id);
				return;
			case 'refund.created':
			case 'refund.updated':
			case 'refund.failed': {
				const { payment_intent } = event.data.object;
				if (typeof payment_intent === 'string') {
					await this.settlement.refundReported(payment_intent);
				}
				return;
			}
			default:
				return;
		}
	}

	private readEvent(payload: Buffer, signature: string): Stripe.Event {
		const secret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
		if (!this.stripe.isConfigured || !secret) {
			this.logger.error('An event of Stripe came, but Stripe is not configured');
			throw new ServiceUnavailableException('Stripe is not configured');
		}
		try {
			return this.stripe.readEvent(payload, signature, secret);
		} catch (error: unknown) {
			this.logger.error(
				'Invalid Stripe webhook signature',
				error instanceof Error ? error.message : String(error),
			);
			throw new BadRequestException('Invalid webhook signature');
		}
	}
}
