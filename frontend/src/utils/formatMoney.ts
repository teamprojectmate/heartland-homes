import i18n from '../i18n';

const NO_BREAK_SPACE = '\u00a0';

/** "1 500 UAH", "199.50 UAH"; in Ukrainian "1 500 грн", "199,50 грн". The spaces keep a price on one line. */
export const formatMoney = (amount: number | string | null | undefined): string => {
	if (amount === null || amount === undefined || amount === '') return '—';
	const value = Math.round(Number(amount) * 100) / 100;
	if (!Number.isFinite(value)) return '—';

	const digits = new Intl.NumberFormat(i18n.language, {
		minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
		maximumFractionDigits: 2,
	})
		.formatToParts(value)
		.map((part) => (part.type === 'group' ? NO_BREAK_SPACE : part.value))
		.join('');
	return `${digits}${NO_BREAK_SPACE}${i18n.t('common.currency')}`;
};
