import '../../i18n';
import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import paymentsReducer, {
	fetchAllPayments,
	fetchPaymentsByUser,
} from '../../store/slices/paymentsSlice';
import AdminPayments from './AdminPayments';

const SIZE = 5;
let all: { id: number; status: string }[];
const get = vi.spyOn(api, 'get');

type Params = { page: number; status?: string };
/** Answers like the API: only the rows of the page, and how many pages there are. */
const answer = (params: Params) => {
	const found = all.filter(({ status }) => !params.status || status === params.status);
	const content = found
		.slice(params.page * SIZE, (params.page + 1) * SIZE)
		.map((payment) => ({ ...payment, bookingId: 1000 + payment.id, amount: 1 }));
	return { data: { content, page: params.page, totalPages: Math.ceil(found.length / SIZE) } };
};
const asked = () => get.mock.calls.map(([, config]) => config?.params as Params);

beforeEach(() => {
	// 12 payments, 3 pages; 7 of them are paid, 2 pages
	all = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, status: i < 7 ? 'PAID' : 'FAILED' }));
	get.mockReset().mockImplementation(async (_url, config) => answer(config?.params as Params));
});

const Address = () => {
	const navigate = useNavigate();
	return (
		<>
			<output>{useLocation().search}</output>
			<button type="button" onClick={() => navigate(-1)}>
				Back
			</button>
		</>
	);
};
const open = (address = '') => {
	render(
		<Provider store={configureStore({ reducer: { payments: paymentsReducer } })}>
			<MemoryRouter initialEntries={['/', `/admin/payments${address}`]}>
				<Address />
				<AdminPayments />
			</MemoryRouter>
		</Provider>,
	);
};
const address = () => screen.getByRole('status').textContent;
const row = (id: number) => screen.findByText(String(1000 + id));
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const choose = (value: string) =>
	fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value } });

it('keeps the page and the status in the address, and «Back» returns them', async () => {
	open();
	await row(1);
	press('Next');
	expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
	await row(6);
	expect(address()).toBe('?page=2');

	choose('PAID');
	await row(1);
	expect(address()).toBe('?status=PAID');
	press('Next');
	await row(7);
	expect(address()).toBe('?status=PAID&page=2');

	press('Back');
	await row(1);
	expect(address()).toBe('?status=PAID');
	press('Back');
	await row(6);
	expect(screen.getByRole('combobox')).toHaveValue('');
});

it('opens what the address names', async () => {
	open('?status=PAID&page=2');
	await row(7);
	expect(asked()).toEqual([{ page: 1, size: SIZE, status: 'PAID' }]);
	expect(screen.getByRole('combobox')).toHaveValue('PAID');
});

it.each(['?page=0', '?page=-1', '?page=1.5', '?page=x', '?page=99999', '?status=paid'])(
	'an address that means nothing opens the whole list: %s',
	async (search) => {
		open(search);
		await row(1);
		expect(asked()).toEqual([{ page: 0, size: SIZE, status: undefined }]);
	},
);

it('a page past the end opens the last one, and never says that there is nothing', async () => {
	open('?page=9');
	const texts: (string | null)[] = [];
	const watch = new MutationObserver(() => texts.push(document.body.textContent));
	watch.observe(document.body, { childList: true, subtree: true, characterData: true });
	await row(11);
	watch.disconnect();

	expect(address()).toBe('?page=3');
	expect(asked().map(({ page }) => page)).toEqual([8, 2]);
	expect(texts.join()).not.toContain('No payments');
	// Not to the page that does not exist
	press('Back');
	await row(1);
	expect(address()).toBe('');
});

it('the heading and the filter stay while the list is loading, and with nothing found', async () => {
	get.mockReturnValueOnce(new Promise(() => {}));
	open();
	expect(screen.getByRole('heading', { level: 1 })).toBeVisible();
	expect(screen.queryByText('No payments yet')).not.toBeInTheDocument();

	choose('REFUNDED');
	expect(await screen.findByText('No payments with this status')).toBeVisible();
	choose('');
	await row(1);
});

it('says that there are no payments at all', async () => {
	all = [];
	open();
	expect(await screen.findByText('No payments yet')).toBeVisible();
});

it('asks for the same page again after a failed load', async () => {
	get.mockRejectedValueOnce(new Error('No answer'));
	open('?page=2');
	fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
	await row(6);
	expect(asked().map(({ page }) => page)).toEqual([1, 1]);
});

// The manager and a guest use the same place in the store
const LOADS = {
	all: () => fetchAllPayments(),
	own: () => fetchPaymentsByUser({ userId: 1, pageable: { page: 1 } }),
};
it.each([
	['all', 'answer'],
	['all', 'error'],
	['own', 'answer'],
	['own', 'error'],
] as const)('a late load of %s payments changes nothing: %s', async (late, kind) => {
	let finish = () => {};
	get.mockReturnValueOnce(
		new Promise((resolve, reject) => {
			finish = () => (kind === 'answer' ? resolve(answer({ page: 0 })) : reject(new Error('late')));
		}),
	);
	const { dispatch, getState } = configureStore({ reducer: { payments: paymentsReducer } });
	const slow = dispatch(LOADS[late]());
	get.mockResolvedValue(answer({ page: 2 }));
	await dispatch(LOADS[late === 'all' ? 'own' : 'all']());
	const before = getState().payments;
	expect(before).toMatchObject({ fetchStatus: 'succeeded', payments: [{ id: 11 }, { id: 12 }] });
	finish();
	await slow;
	expect(getState().payments).toEqual(before);
});
