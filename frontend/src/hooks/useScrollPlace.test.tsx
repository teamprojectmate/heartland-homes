import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanUp, openSite, startSignedIn } from '../test/sessionSite';
import { useScrollPlace } from './useScrollPlace';

let scroller: HTMLElement;
/** jsdom has no layout, so the farthest place is set by hand. */
let longest = 5000;
const watchers = new Set<() => void>();
const grow = () =>
	act(() => {
		for (const notify of [...watchers]) notify();
	});
const getScroller = () => scroller;
let list: HTMLElement;
const getList = () => list;
/** The places outlive a test, so each one starts from its own step of the history. */
let testNumber = 0;

const Site = () => {
	useScrollPlace('page', getScroller);
	useScrollPlace('list', getList);
	const navigate = useNavigate();
	return (
		<main>
			<Link to="/listing">listing</Link>
			<Link to="/?guests=2">filter</Link>
			<Link to="/closed">closed</Link>
			<button type="button" onClick={() => navigate(-1)}>
				back
			</button>
			<button type="button" onClick={() => navigate(1)}>
				forward
			</button>
			<Routes>
				<Route path="/closed" element={<Navigate to="/login" replace />} />
				<Route path="*" element={null} />
			</Routes>
		</main>
	);
};

beforeEach(() => {
	longest = 5000;
	list = document.createElement('section');
	let top = 0;
	scroller = document.body.appendChild(document.createElement('div'));
	Object.defineProperty(scroller, 'scrollTop', {
		// As in a browser, a page that has become shorter does not go back by itself
		get: () => {
			top = Math.min(top, longest);
			return top;
		},
		set: (value: number) => {
			top = Math.min(value, longest);
		},
	});
	Object.defineProperty(scroller, 'scrollHeight', { get: () => longest });
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(private notify: () => void) {}
			observe() {
				watchers.add(this.notify);
			}
			disconnect() {
				watchers.delete(this.notify);
			}
		},
	);
	render(
		<MemoryRouter initialEntries={[{ pathname: '/', key: `start ${testNumber++}` }]}>
			<Site />
		</MemoryRouter>,
		{ container: scroller },
	);
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	scroller.remove();
});

const scrollTo = (top: number) => {
	scroller.scrollTop = top;
	fireEvent.scroll(scroller);
};
const press = (name: string) => fireEvent.click(screen.getByText(name));

it('a new page opens from its start, back and forward return to the same place', () => {
	scrollTo(900);
	press('listing');
	expect(scroller.scrollTop).toBe(0);
	scrollTo(300);

	press('back');
	expect(scroller.scrollTop).toBe(900);
	scrollTo(1200);
	press('forward');
	expect(scroller.scrollTop).toBe(300);
	press('back');
	expect(scroller.scrollTop).toBe(1200);
});

it('a page that sends to sign-in opens it from the start too', () => {
	scrollTo(900);
	press('closed');
	expect(scroller.scrollTop).toBe(0);
});

it('a new address of the same page does not move it, and back from another page finds it', () => {
	scrollTo(900);
	press('filter');
	expect(scroller.scrollTop).toBe(900);

	press('listing');
	press('back');
	expect(scroller.scrollTop).toBe(900);
});

const goBackToShortPage = () => {
	scrollTo(900);
	press('listing');
	longest = 200; // the list is still loading
	press('back');
	fireEvent.scroll(scroller);
	expect(scroller.scrollTop).toBe(200);
};

it('waits until the page is long enough, also when it becomes shorter once more', () => {
	goBackToShortPage();
	longest = 5000;
	grow();
	expect(scroller.scrollTop).toBe(900);

	longest = 600;
	grow();
	expect(scroller.scrollTop).toBe(600);
	longest = 5000;
	grow();
	expect(scroller.scrollTop).toBe(900);
});

it.each([100, 1500, 5000])(
	'does not pull the page back from a message that has scrolled to itself, to %i',
	(place) => {
		goBackToShortPage();
		longest = 5000;
		grow();
		scroller.scrollTop = place;
		grow();
		expect(scroller.scrollTop).toBe(place);
		fireEvent.scroll(scroller);

		press('forward');
		press('back');
		expect(scroller.scrollTop).toBe(place);
	},
);

it('remembers the place also when the visitor leaves before the page has loaded', () => {
	goBackToShortPage();
	press('forward');
	longest = 0;
	grow();
	longest = 5000;
	grow(); // what the first page was waiting for must not move this one
	expect(scroller.scrollTop).toBe(0);
	press('back');
	expect(scroller.scrollTop).toBe(900);
});

it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])(
	'does not pull back a visitor who scrolls by themselves: %s',
	(move) => {
		goBackToShortPage();
		window.dispatchEvent(new Event(move));
		scrollTo(50);
		longest = 5000;
		grow();
		expect(scroller.scrollTop).toBe(50);

		press('forward');
		press('back');
		expect(scroller.scrollTop).toBe(50);
	},
);

it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])(
	'does not move the page once the visitor has started to use it: %s',
	(move) => {
		goBackToShortPage();
		expect(scroller.style.overflowAnchor).toBe('none');
		window.dispatchEvent(new Event(move));
		// The browser keeps the text under the eyes of the visitor again
		expect(scroller.style.overflowAnchor).toBe('');
		longest = 5000;
		grow();
		expect(scroller.scrollTop).toBe(200);
	},
);

it('two elements of one page keep their own places', () => {
	scrollTo(900);
	list.scrollTop = 70;
	fireEvent.scroll(list);
	press('listing');
	expect(list.scrollTop).toBe(0);

	press('back');
	expect([scroller.scrollTop, list.scrollTop]).toEqual([900, 70]);
});

it('the site itself opens a new page from its start', async () => {
	cleanup();
	startSignedIn();
	const { container } = await openSite('/listing');
	container.id = 'root';
	container.scrollTop = 700;

	fireEvent.click(within(container).getByRole('link', { name: 'Heartland Homes' }));
	expect(await screen.findByText('home')).toBeInTheDocument();
	expect(container.scrollTop).toBe(0);
	cleanUp();
});
