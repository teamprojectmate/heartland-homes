import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import i18n from '../../i18n';
import FAQ from './FAQ';

afterEach(() => i18n.changeLanguage('en'));

it.each(['en', 'uk'])(
	'names the button of the booking form as it is there: %s',
	async (language) => {
		await i18n.changeLanguage(language);
		render(<FAQ />);
		expect(
			screen.getByText(new RegExp(`[“«]${i18n.t('booking.bookNow')}[”»]`)),
		).toBeInTheDocument();
	},
);
