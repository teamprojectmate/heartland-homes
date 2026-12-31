/** The guests from an address: a bigger number becomes the maximum, anything else becomes one. */
export const guestsFrom = (value: string | null, max: number): number =>
	/^\d+$/.test(value ?? '') ? Math.min(Math.max(Number(value), 1), max) : 1;
