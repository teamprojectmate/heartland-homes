import { useLayoutEffect, useRef } from 'react';

/** For a `<dialog>` that is a window over the page as long as it is rendered: `<dialog {...modal}>`. */
export const useModalWindow = (onClosed: () => void) => {
	const ref = useRef<HTMLDialogElement>(null);

	// Closed before React removes it: only then the browser gives the focus back to the pressed button
	useLayoutEffect(() => {
		const dialog = ref.current;
		dialog?.showModal();
		return () => dialog?.close();
	}, []);

	// The event comes late: by then the window may have been opened again
	const onClose = () => {
		if (!ref.current?.open) onClosed();
	};
	return { ref, onClose };
};
