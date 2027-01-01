import { useId, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Question } from '../utils/questions';

type QuestionWindowProps = {
	question: Question;
	onAnswer: (yes: boolean) => void;
};

/** Asks before something that cannot be undone. Escape means «no». */
const QuestionWindow = ({ question, onAnswer }: QuestionWindowProps) => {
	const { t } = useTranslation();
	const id = useId();
	const windowRef = useRef<HTMLDialogElement>(null);
	const safeRef = useRef<HTMLButtonElement>(null);

	// Closed before React removes it: only then the browser gives the focus back to the pressed button
	useLayoutEffect(() => {
		const dialog = windowRef.current;
		dialog?.showModal();
		safeRef.current?.focus();
		return () => dialog?.close();
	}, []);

	return (
		<dialog
			ref={windowRef}
			className="question-window"
			aria-labelledby={`${id}-title`}
			aria-describedby={`${id}-text`}
			// The event comes late: by then the window may have been opened again
			onClose={() => {
				if (!windowRef.current?.open) onAnswer(false);
			}}
		>
			<h2 id={`${id}-title`}>{question.title}</h2>
			<p id={`${id}-text`}>{question.text}</p>
			<div className="question-window-actions">
				<button type="button" className="btn btn-danger" onClick={() => onAnswer(true)}>
					{question.yes}
				</button>
				<button
					ref={safeRef}
					type="button"
					className="btn btn-outline"
					onClick={() => onAnswer(false)}
				>
					{question.no ?? t('common.cancel')}
				</button>
			</div>
		</dialog>
	);
};

export default QuestionWindow;
