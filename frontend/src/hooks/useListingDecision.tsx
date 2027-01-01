import { type RefObject, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateAccommodationStatus } from '../api/accommodations/accommodationService';
import Notification from '../components/Notification';
import type { Accommodation } from '../types';
import { getApiErrorMessage } from '../utils/accommodationPayload';
import { rejectListingQuestion } from '../utils/questions';
import { useKeptFocus } from './useKeptFocus';
import { useOpenId } from './useLoadById';
import { useQuestion } from './useQuestion';
import { useRecountWaiting } from './useWaitingCount';

export type Decision = 'PERMITTED' | 'REJECTED';

/** A new version appears under the pointer: the second click of a double one must not approve it. */
const LOOK_FIRST_MS = 1000;

type Options = {
	id: number | string | undefined;
	/** The listing on the screen, `null` while it is loading */
	shown: unknown;
	headingRef: RefObject<HTMLHeadingElement | null>;
	onSaved: (saved: Pick<Accommodation, 'status' | 'updatedAt'>) => void;
	reload: () => void;
};

/** Another version is saved, or the listing is deleted. */
const isOutdated = (err: unknown): boolean =>
	[404, 409].includes((err as { response?: { status?: number } })?.response?.status ?? 0);

/** A manager approves or rejects the version of the listing that is on the screen. */
export const useListingDecision = ({ id, shown, headingRef, onSaved, reload }: Options) => {
	const { t } = useTranslation();
	const { ask, questionWindow } = useQuestion();
	const recount = useRecountWaiting();
	const openIdRef = useOpenId(id);
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<{ id: typeof id; message: string; key: number } | null>(null);
	const [isNewVersion, setIsNewVersion] = useState(false);
	useEffect(() => {
		if (!isNewVersion || !shown) return;
		const timer = setTimeout(() => setIsNewVersion(false), LOOK_FIRST_MS);
		return () => clearTimeout(timer);
	}, [isNewVersion, shown]);
	const keepFocus = useKeptFocus(headingRef, isSaving ? null : shown);

	/** An answer that comes when another listing is open, or none, changes nothing here. */
	const decide = async (listing: Accommodation, next: Decision) => {
		if (next === 'REJECTED' && !(await ask(rejectListingQuestion(listing, t)))) return;
		const isHere = () => openIdRef.current === id;
		// The old notice stays until the answer: without it the page would move up under the pointer,
		// and the second click of a double one would press another button
		setIsSaving(true);
		try {
			const { status, updatedAt } = await updateAccommodationStatus(listing, next);
			if (isHere()) {
				setError(null);
				onSaved({ status, updatedAt });
				// On a phone the buttons are far below the new status
				headingRef.current?.scrollIntoView({ block: 'nearest' });
			}
			recount();
		} catch (err: unknown) {
			if (!isHere()) return;
			const message = getApiErrorMessage(err, 'Failed to update accommodation status');
			// With a new key the same words again are a new notice: read aloud and scrolled to
			setError((now) => ({ id, message, key: (now?.key ?? 0) + 1 }));
			// The listing is not the one on the screen any more: the new version has to be read
			if (isOutdated(err)) {
				setIsNewVersion(true);
				reload();
			}
		} finally {
			setIsSaving(false);
			keepFocus();
		}
	};

	const notice = error && error.id === id && (
		<Notification
			key={error.key}
			message={error.message}
			type="danger"
			onClose={() => setError(null)}
			scrollIntoView
		/>
	);
	return { decide, isClosed: isSaving || isNewVersion, notice, questionWindow };
};
