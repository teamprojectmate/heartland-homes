import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { SettlementService } from './settlement.service';
import { StripeGateway } from './stripe-gateway.service';
import { StripeWebhookService } from './stripe-webhook.service';

describe('StripeWebhookService without its keys', () => {
	it.each([
		['the secret key', { STRIPE_WEBHOOK_SECRET: 'whsec_fake' }],
		['the secret of the events', { STRIPE_SECRET_KEY: 'sk_test_fake' }],
	])('%s: an error, so that Stripe sends the event again', async (_name, keys) => {
		const values: Record<string, string> = keys;
		const config = { get: (key: string) => values[key] } as unknown as ConfigService;
		const webhook = new StripeWebhookService(
			config,
			new StripeGateway(config),
			{} as SettlementService,
		);

		await expect(webhook.handle(Buffer.from('{}'), 'signature')).rejects.toThrow(
			ServiceUnavailableException,
		);
	});
});
