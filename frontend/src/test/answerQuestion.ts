import { act, fireEvent, screen, within } from '@testing-library/react';

/** Presses a button of the window with a question, waits for what follows, returns its text. */
export const answerQuestion = async (answer: 'yes' | 'no'): Promise<string> => {
	// The menu of a phone is a «dialog» too, but not this tag
	const dialog = screen
		.getAllByRole('dialog')
		.find((element) => element instanceof HTMLDialogElement) as HTMLElement;
	const text = dialog.textContent ?? '';
	const [yes, no] = within(dialog).getAllByRole('button');
	// The page gets the answer a little later: a check right after the click would see nothing yet
	await act(async () => {
		fireEvent.click(answer === 'yes' ? yes : no);
	});
	return text;
};
