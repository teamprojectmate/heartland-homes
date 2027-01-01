import { useCallback, useRef, useState } from 'react';
import { getApiErrorMessage } from '../utils/accommodationPayload';
import { useKeptFocus } from './useKeptFocus';
import { useOpenId } from './useLoadById';

type Notice = { id?: string; message: string; type: 'danger' | 'info' };

/** The actions of the page of one record: one at a time, with a notice over the page. */
export const usePageAction = (id: string | undefined) => {
	const openIdRef = useOpenId(id);
	const [isSaving, setIsSaving] = useState(false);
	const [notice, setNotice] = useState<Notice | null>(null);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const keepFocus = useKeptFocus(headingRef, isSaving);

	/** An answer that comes when another record is open, or none, changes nothing here. */
	const run = async <Answer>(
		action: () => Promise<Answer>,
		onDone: (answer: Answer) => void,
		fallback: string,
	) => {
		const isHere = () => openIdRef.current === id;
		setNotice(null);
		setIsSaving(true);
		try {
			const answer = await action();
			if (isHere()) onDone(answer);
		} catch (err: unknown) {
			if (isHere()) setNotice({ id, message: getApiErrorMessage(err, fallback), type: 'danger' });
		} finally {
			setIsSaving(false);
			keepFocus();
		}
	};

	return {
		run,
		isSaving,
		headingRef,
		/** Shown over the record to which it belongs */
		notice: notice?.id === id ? notice : null,
		tell: (message: string) => setNotice({ id, message, type: 'info' }),
		closeNotice: useCallback(() => setNotice(null), []),
	};
};
