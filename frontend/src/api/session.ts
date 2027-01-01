import { nanoid } from '@reduxjs/toolkit';
import axios from 'axios';
import type { User } from '../types';
import { API_URL } from './apiUrl';
import { isRefusal, patientAdapter } from './patientAdapter';

/**
 * The key to the session is in a cookie that no script can read. The page keeps a token for an
 * hour in its memory, and in `localStorage` only a mark that says who is signed in.
 */
type SessionMark = {
	/** New at every sign-in: all guests of the demo have the same user id. */
	signInId: string;
	userId: number;
	role?: string;
	isDemo: boolean;
};

type SessionHandlers = {
	restoring: () => void;
	confirmed: (user: User) => void;
	unconfirmed: (error: unknown) => void;
	refused: () => void;
	/** Another person, or nobody, is signed in now: the page must forget the previous one. */
	left: () => void;
};

const MARK_KEY = 'session';

const readMark = (): SessionMark | null => {
	try {
		const saved = JSON.parse(localStorage.getItem(MARK_KEY) || 'null');
		return typeof saved?.signInId === 'string' && typeof saved.userId === 'number' ? saved : null;
	} catch {
		return null;
	}
};

const saveMark = (signInId: string, { id, role, isDemo }: User): SessionMark => {
	const saved = { signInId, userId: id, role, isDemo: Boolean(isDemo) };
	localStorage.setItem(MARK_KEY, JSON.stringify(saved));
	return saved;
};

let token: string | null = null;
let mark = readMark();
let renewal: { signInId: string; done: Promise<void> } | null = null;
let handlers: SessionHandlers | null = null;

// Earlier versions of the site kept their tokens here
sessionStorage.removeItem('auth');
sessionStorage.removeItem('userProfile');

export const getToken = (): string | null => token;
export const getMark = (): SessionMark | null => mark;

const isChangedInOtherTab = () => readMark()?.signInId !== mark?.signInId;

export const openSession = (newToken: string, user: User): void => {
	token = newToken;
	mark = saveMark(nanoid(), user);
};

export const closeSession = (): void => {
	if (!isChangedInOtherTab()) localStorage.removeItem(MARK_KEY);
	token = null;
	mark = null;
};

const leavePage = () => {
	token = null;
	mark = readMark();
	// Before the reload: a changed form would ask about it while the session looks alive
	handlers?.left();
	window.location.reload();
	restoreSession();
};

/** Browser tabs share one session. Returns true when it has changed and the page is on its way out. */
export const followOtherTabs = (): boolean => {
	if (!isChangedInOtherTab()) return false;
	leavePage();
	return true;
};

const requestToken = async (started: SessionMark) => {
	const isRestoring = token === null;
	// A late answer about an old session must not touch the next one
	const isSameSession = () => mark?.signInId === started.signInId && !isChangedInOtherTab();
	if (isRestoring) handlers?.restoring();

	try {
		const { data } = await axios.post<{ token: string; user: User }>(
			`${API_URL}/auth/refresh`,
			{},
			{ adapter: patientAdapter },
		);
		if (!isSameSession()) return;
		if (data.user.id !== started.userId) {
			// Someone signed in elsewhere in this browser, and that tab had no time to say so
			saveMark(nanoid(), data.user);
			leavePage();
			return;
		}
		token = data.token;
		if (!isRestoring) return;
		mark = saveMark(started.signInId, data.user);
		handlers?.confirmed(data.user);
	} catch (err: unknown) {
		if (!isSameSession()) return;
		// A server that is asleep or broken does not end the session
		if (!isRefusal(err)) {
			if (isRestoring) handlers?.unconfirmed(err);
			throw err;
		}
		closeSession();
		// Without a token nothing personal has been loaded yet
		if (isRestoring) handlers?.refused();
		else leavePage();
	}
};

/** One request for a new token at a time. Fails only when the server gives no clear answer. */
export const renewToken = async (): Promise<void> => {
	if (!mark) return;
	if (renewal?.signInId !== mark.signInId) {
		const started = {
			signInId: mark.signInId,
			done: requestToken(mark).finally(() => {
				if (renewal === started) renewal = null;
			}),
		};
		renewal = started;
	}
	await renewal.done;
};

/** While there is a mark, nothing is sent as a guest: an owner would not find their own listing. */
export const waitForSession = async (): Promise<void> => {
	while (mark && !token) {
		followOtherTabs();
		await renewToken();
	}
};

export const restoreSession = (): void => {
	// The handler `unconfirmed` has already told the page
	waitForSession().catch(() => {});
};

export const followSession = (newHandlers: SessionHandlers): (() => void) => {
	handlers = newHandlers;
	window.addEventListener('storage', followOtherTabs);
	// A page opened with «Back» comes from memory and has missed the event
	window.addEventListener('pageshow', followOtherTabs);
	restoreSession();

	return () => {
		handlers = null;
		window.removeEventListener('storage', followOtherTabs);
		window.removeEventListener('pageshow', followOtherTabs);
	};
};
