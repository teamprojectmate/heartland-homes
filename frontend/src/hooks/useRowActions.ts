import { type RefObject, useEffect, useRef, useState } from 'react';
import { getApiErrorMessage } from '../utils/accommodationPayload';
import { useKeptFocus } from './useKeptFocus';

type OpenedList = {
	address: string;
	isFiltered: boolean;
	isLoading: () => boolean;
	reload: () => void;
};
type Options<Row> = {
	opened: OpenedList;
	rows: Row[] | undefined;
	changeRows: (change: (rows: Row[]) => Row[]) => void;
	headingRef: RefObject<HTMLHeadingElement | null>;
	/** Keys of the "apiErrors" translations, when the API has not said what is wrong */
	failed: { action?: string; remove?: string };
};

/** Saves and deletes the rows of an opened list, one action of a row at a time. */
export const useRowActions = <Row extends { id: number }>({
	opened,
	rows,
	changeRows,
	headingRef,
	failed,
}: Options<Row>) => {
	const [error, setError] = useState<{ address?: string; message: string } | null>(null);
	const [savingIds, setSavingIds] = useState<readonly number[]>([]);
	// A second press can come before the next render
	const savingRef = useRef(new Set<number>());
	const keepFocus = useKeptFocus(headingRef, rows);

	// An action can be answered when another page is open, or none: that one must be read again
	const openedRef = useRef<OpenedList | null>(null);
	useEffect(() => {
		openedRef.current = opened;
		return () => {
			openedRef.current = null;
		};
	});

	// The old notice goes first, so that the same one again is a new one and is scrolled to
	const run = async <Answer>(
		id: number,
		action: () => Promise<Answer>,
		onDone: (answer: Answer) => void,
		fallback = '',
	) => {
		const saving = savingRef.current;
		if (saving.has(id)) return;
		saving.add(id);
		setSavingIds([...saving]);
		setError(null);
		try {
			onDone(await action());
			keepFocus();
		} catch (err: unknown) {
			// Shown over the page that is open now, and gone with it
			const address = openedRef.current?.address;
			setError({ address, message: getApiErrorMessage(err, fallback) });
		} finally {
			saving.delete(id);
			setSavingIds([...saving]);
		}
	};

	return {
		savingIds,
		actionError: error?.address === opened.address ? error.message : null,
		closeActionError: () => setError(null),

		/** Saves a row; the answer may have only the fields that have changed. */
		change: (id: number, action: () => Promise<Partial<Row>>) =>
			run(
				id,
				action,
				(answer) => {
					changeRows((now) => now.map((row) => (row.id === id ? { ...row, ...answer } : row)));
					// The row may no longer fit the filter, and a list on its way may have its old status
					const list = openedRef.current;
					if (list && (list.isFiltered || list.isLoading())) list.reload();
				},
				failed.action,
			),

		remove: (id: number, action: () => Promise<void>) =>
			run(
				id,
				action,
				() => {
					changeRows((now) => now.filter((row) => row.id !== id));
					// Its place is taken by a row of the next page
					openedRef.current?.reload();
				},
				failed.remove,
			),
	};
};
