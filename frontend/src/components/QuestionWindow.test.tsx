import '../i18n';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, useState } from 'react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it } from 'vitest';
import { useQuestion } from '../hooks/useQuestion';

const Page = () => {
	const { ask, questionWindow } = useQuestion();
	const [answers, setAnswers] = useState<boolean[]>([]);
	const press = async () => {
		const yes = await ask({ title: 'Delete it?', text: 'For good.', yes: 'Delete' });
		setAnswers((now) => [...now, yes]);
	};
	return (
		<>
			<button type="button" onClick={press}>
				Remove
			</button>
			<p data-testid="answers">{answers.join()}</p>
			{questionWindow}
		</>
	);
};

const open = async () => {
	render(
		<StrictMode>
			<MemoryRouter initialEntries={['/1']}>
				<Link to="/2">another</Link>
				<Routes>
					<Route path="/:id" element={<Page />} />
				</Routes>
			</MemoryRouter>
		</StrictMode>,
	);
	await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
};
const answers = () => screen.getByTestId('answers').textContent;

it('names itself, says what will happen, and starts on the safe button', async () => {
	await open();
	const dialog = screen.getByRole('dialog', { name: 'Delete it?' });
	expect(dialog).toHaveAccessibleDescription('For good.');
	expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
	expect(answers()).toBe('');
});

it.each([
	['Delete', 'true'],
	['Cancel', 'false'],
])('«%s» answers %s, and the window can be opened again', async (name, answer) => {
	await open();
	await userEvent.click(screen.getByRole('button', { name }));
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(answers()).toBe(answer);

	await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
	expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('a window closed by the browser, as with Escape, means «no»', async () => {
	await open();
	await act(async () => screen.getByRole<HTMLDialogElement>('dialog').close());
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(answers()).toBe('false');
});

it('closes without «yes» when the same page opens with another address', async () => {
	await open();
	await userEvent.click(screen.getByRole('link', { name: 'another' }));
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(answers()).not.toContain('true');
});
