import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/** How far each step of the history was scrolled. */
const places = new Map<string, number>();

/** A person who does one of these scrolls by themselves. */
const OWN_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

/**
 * Scrolls to `top` and stays there while the page loads: meanwhile it can be too short, or grow and
 * shrink again. Ends when the visitor, or another part of the page, scrolls somewhere else.
 */
const holdPlace = (scroller: HTMLElement, top: number) => {
	let isHolding = true;
	let lastTop = 0;
	const goThere = () => {
		scroller.scrollTop = top;
		lastTop = scroller.scrollTop;
	};
	const stop = () => {
		isHolding = false;
		scroller.style.overflowAnchor = '';
		observer.disconnect();
		for (const move of OWN_MOVES) window.removeEventListener(move, stop);
	};
	/** False when somebody has scrolled away. */
	const isStillHolding = () => {
		const { scrollTop, scrollHeight, clientHeight } = scroller;
		// A page that has become shorter moves to its end by itself
		const isTooShort = scrollTop < top && scrollTop >= scrollHeight - clientHeight - 1;
		if (isHolding && scrollTop !== lastTop && !isTooShort) stop();
		return isHolding;
	};
	const observer = new ResizeObserver(() => {
		if (isStillHolding()) goThere();
	});

	// Meanwhile the browser must not move the page after its content too
	scroller.style.overflowAnchor = 'none';
	goThere();
	if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
	for (const move of OWN_MOVES) window.addEventListener(move, stop, { passive: true });
	return { isStillHolding, stop };
};

/**
 * A new page opens from its start; "Back" and "Forward" return to the same place. A change of the
 * address on the same page does not move it. The browser does this only for the window, and here
 * other elements scroll. `getScroller` must keep its identity between renders.
 */
export const useScrollPlace = (name: string, getScroller: () => HTMLElement | null): void => {
	const { key, pathname } = useLocation();
	const lastPathRef = useRef<string | null>(null);

	useLayoutEffect(() => {
		const scroller = getScroller();
		if (!scroller) return;
		const place = `${name} ${key}`;
		const isNewPage = lastPathRef.current !== pathname;
		lastPathRef.current = pathname;

		// Only "Back" and "Forward" come to a step that has a place already
		const top = places.get(place);
		if (isNewPage) scroller.scrollTop = 0;
		const held = top === undefined ? null : holdPlace(scroller, top);

		const save = () => {
			if (!held?.isStillHolding()) places.set(place, scroller.scrollTop);
		};
		save();
		scroller.addEventListener('scroll', save, { passive: true });
		return () => {
			scroller.removeEventListener('scroll', save);
			held?.stop();
		};
	}, [name, getScroller, key, pathname]);
};
