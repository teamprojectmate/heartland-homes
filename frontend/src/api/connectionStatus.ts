export type ConnectionStatus = 'ok' | 'waking' | 'offline';

/** A shorter wait is normal; a longer one usually means that the free server was asleep. */
export const SLOW_REQUEST_MS = 3000;

let slowRequests = 0;
let requestsWithoutInternet = 0;
const listeners = new Set<() => void>();

const notify = () => {
	for (const listener of listeners) listener();
};

export const getConnectionStatus = (): ConnectionStatus => {
	if (requestsWithoutInternet > 0) return 'offline';
	if (slowRequests === 0) return 'ok';
	return navigator.onLine ? 'waking' : 'offline';
};

export const subscribeToConnectionStatus = (listener: () => void): (() => void) => {
	listeners.add(listener);
	window.addEventListener('online', listener);
	window.addEventListener('offline', listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener('online', listener);
		window.removeEventListener('offline', listener);
	};
};

/** Call at the start of a request; call the returned function when the request ends. */
export const trackRequest = (): (() => void) => {
	let isSlow = false;
	const timer = setTimeout(() => {
		isSlow = true;
		slowRequests += 1;
		notify();
	}, SLOW_REQUEST_MS);

	return () => {
		clearTimeout(timer);
		if (!isSlow) return;
		slowRequests -= 1;
		notify();
	};
};

/** Call when a request starts to wait for the internet; call the returned function when it stops. */
export const trackWaitForInternet = (): (() => void) => {
	requestsWithoutInternet += 1;
	notify();
	return () => {
		requestsWithoutInternet -= 1;
		notify();
	};
};
