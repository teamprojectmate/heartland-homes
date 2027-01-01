import { useId, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useModalWindow } from '../hooks/useModalWindow';
import type { Question } from '../utils/questions';

type QuestionWindowProps = {
	question: Question;
	onAnswer: (yes: boolean) => void;
};

/** Asks before something that cannot be undone. Escape means «no». */
const QuestionWindow = ({ question, onAnswer }: QuestionWindowProps) => {
	const { t } = useTranslation();
	const id = useId();
	const safeRef = useRef<HTMLButtonElement>(null);

	const modal = useModalWindow(() => onAnswer(false));
	useLayoutEffect(() => safeRef.current?.focus(), []);

	return (
		<dialog
			{...modal}
			className="question-window"
			aria-labelledby={`${id}-title`}
			aria-describedby={`${id}-text`}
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
