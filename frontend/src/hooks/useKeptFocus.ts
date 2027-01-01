import { type RefObject, useEffect, useState } from 'react';

/**
 * A pressed button can go away with the answer, and the keyboard with it: then the heading takes
 * the focus. Call the returned function after an action; `shown` is what the answer changes.
 */
export const useKeptFocus = (
	headingRef: RefObject<HTMLHeadingElement | null>,
	shown: unknown,
): (() => void) => {
	const [hasActed, setHasActed] = useState(false);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a change of `shown` is the reason to look
	useEffect(() => {
		if (hasActed && document.activeElement === document.body)
			headingRef.current?.focus({ preventScroll: true });
	}, [hasActed, shown, headingRef]);
	return () => setHasActed(true);
};
