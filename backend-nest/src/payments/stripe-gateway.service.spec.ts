import { type RefundState, refundState } from './stripe-gateway.service';

describe('refundState, 600 paid', () => {
	it.each<[string, [string, number][], RefundState]>([
		['no refunds', [], 'none'],
		['all of it', [['succeeded', 600]], 'succeeded'],
		[
			'two parts by hand',
			[
				['succeeded', 200],
				['succeeded', 400],
			],
			'succeeded',
		],
		['a part by hand', [['succeeded', 200]], 'none'],
		['on its way', [['pending', 600]], 'pending'],
		['the bank wants an action', [['requires_action', 600]], 'pending'],
		[
			'a part and the rest on its way',
			[
				['succeeded', 200],
				['pending', 400],
			],
			'pending',
		],
		['not accepted', [['failed', 600]], 'failed'],
		[
			'not accepted, then done by hand',
			[
				['succeeded', 600],
				['failed', 600],
			],
			'succeeded',
		],
		['taken back in the dashboard', [['canceled', 600]], 'none'],
	])('%s', (_name, refunds, expected) => {
		const list = refunds.map(([status, amount]) => ({ status, amount }));
		expect(refundState(list, 600)).toBe(expected);
	});
});
