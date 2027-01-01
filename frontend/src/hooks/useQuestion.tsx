import { type ReactNode, useCallback, useState } from 'react';
import { useLocation } from 'react-router-dom';
import QuestionWindow from '../components/QuestionWindow';
import type { Question } from '../utils/questions';

type Opened = { question: Question; pathname: string; answer: (yes: boolean) => void };

/**
 * `if (!(await ask(question))) return;` The page has to show `questionWindow`.
 * When another page opens, the window closes and the question stays without an answer.
 */
export const useQuestion = (): {
	ask: (question: Question) => Promise<boolean>;
	questionWindow: ReactNode;
} => {
	const { pathname } = useLocation();
	const [opened, setOpened] = useState<Opened | null>(null);
	// The same page can show another booking: the question was not about it
	if (opened && opened.pathname !== pathname) setOpened(null);

	const ask = useCallback(
		(question: Question) =>
			new Promise<boolean>((resolve) => {
				const answer = (yes: boolean) => {
					setOpened(null);
					resolve(yes);
				};
				setOpened({ question, pathname, answer });
			}),
		[pathname],
	);

	const questionWindow = opened && (
		<QuestionWindow question={opened.question} onAnswer={opened.answer} />
	);
	return { ask, questionWindow };
};
