import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../api/axios';
import i18n from '../../i18n';
import { setUser } from '../../store/slices/authSlice';
import { store } from '../../store/store';
import Login from './Login';
import Register from './Register';

const post = vi.spyOn(api, 'post');

const TEXTS = {
	en: {
		tooMany: 'Too many attempts. Please try again later.',
		wrong: 'Invalid email or password',
	},
	uk: {
		tooMany: 'Забагато спроб. Спробуйте ще раз пізніше.',
		wrong: 'Невірний логін або пароль',
	},
} as const;

const refuse = (status: number, message: string) => {
	const config = {} as InternalAxiosRequestConfig;
	const response = { status, data: { message }, config } as AxiosResponse;
	post.mockRejectedValue(new AxiosError('failed', 'ERR', config, null, response));
};
const open = (page: ReactElement) =>
	render(
		<Provider store={store}>
			<MemoryRouter>{page}</MemoryRouter>
		</Provider>,
	).container;

/** Fills every field of the form and sends it. */
const send = async (page: ReactElement) => {
	const form = open(page).querySelector('form');
	for (const field of form?.querySelectorAll('input') ?? []) {
		await userEvent.type(field, field.type === 'email' ? 'person@test.com' : 'Password123');
	}
	await userEvent.click(form?.querySelector('[type=submit]') as Element);
};

describe.each(['en', 'uk'] as const)('too many attempts, %s', (language) => {
	const texts = TEXTS[language];

	beforeEach(async () => {
		await i18n.changeLanguage(language);
		store.dispatch(setUser(null));
	});

	it('the sign-in does not call the password wrong', async () => {
		refuse(429, 'Too many requests');
		await send(<Login />);

		expect(await screen.findByText(texts.tooMany)).toBeInTheDocument();
		expect(screen.queryByText(texts.wrong)).not.toBeInTheDocument();
	});

	it('a wrong password is still called so', async () => {
		refuse(401, 'Invalid credentials');
		await send(<Login />);

		expect(await screen.findByText(texts.wrong)).toBeInTheDocument();
	});

	it('the registration says it too', async () => {
		refuse(429, 'Too many requests');
		await send(<Register />);

		expect(await screen.findByText(texts.tooMany)).toBeInTheDocument();
	});
});
