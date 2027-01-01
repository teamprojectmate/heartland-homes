import { type ReactNode, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'react-redux';
import { type BlockerFunction, useBlocker, useNavigate } from 'react-router-dom';
import QuestionWindow from '../components/QuestionWindow';
import type { RootState } from '../store/store';
import { leaveFormQuestion } from '../utils/questions';
import { protectForm } from '../utils/unsavedForm';
import { useQuestion } from './useQuestion';

/**
 * Asks before the changes are lost: at a link, «Back», «Sign out» and a closed browser tab.
 * The page has to show `leaveWindow`, and to leave with `leaveSaved` when there is nothing to lose.
 */
export const useUnsavedForm = (
	isDirty: boolean,
): { leaveWindow: ReactNode; leaveSaved: (path: string) => void } => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const store = useStore<RootState>();
	const { ask, questionWindow } = useQuestion();
	const isSavedRef = useRef(false);

	const hasLosses = useCallback(
		() =>
			isDirty &&
			!isSavedRef.current &&
			// A session that has ended takes the person to the sign-in, and no answer can stop that.
			// Read from the store: the page itself learns about it a moment later
			store.getState().auth.session === 'signedIn',
		[isDirty, store],
	);

	const shouldAsk = useCallback<BlockerFunction>(
		({ currentLocation, nextLocation }) =>
			currentLocation.pathname !== nextLocation.pathname && hasLosses(),
		[hasLosses],
	);
	const blocker = useBlocker(shouldAsk);

	useEffect(() => {
		if (!isDirty) return;
		const keepTab = (e: BeforeUnloadEvent) => {
			if (hasLosses()) e.preventDefault();
		};
		window.addEventListener('beforeunload', keepTab);
		const endProtection = protectForm(async () => !hasLosses() || ask(leaveFormQuestion(t)));
		return () => {
			window.removeEventListener('beforeunload', keepTab);
			endProtection();
		};
	}, [isDirty, hasLosses, ask, t]);

	return {
		leaveWindow:
			blocker.state === 'blocked' ? (
				<QuestionWindow
					question={leaveFormQuestion(t)}
					onAnswer={(yes) => (yes ? blocker.proceed() : blocker.reset())}
				/>
			) : (
				questionWindow
			),
		leaveSaved: (path) => {
			isSavedRef.current = true;
			navigate(path);
		},
	};
};
