import { Suspense, useEffect } from 'react';
import authService from './api/auth/authService';
import { isRefusal } from './api/patientAdapter';
import ConnectionStatus from './components/ConnectionStatus';
import ErrorBoundary from './components/ErrorBoundary';
import Footer from './components/Footer';
import Header from './components/Header';
import ScrollToTop from './components/ScrollToTop';
import { PageSkeleton } from './components/skeletons';
import AppRoutes from './routes/AppRoutes';
import { useAppDispatch, useAppStore } from './store/hooks';
import { reset, setUser } from './store/slices/authSlice';

import './styles/main.scss';
import { normalizeRole } from './utils/roles';

function App() {
	const dispatch = useAppDispatch();
	const store = useAppStore();

	useEffect(() => {
		const stored = JSON.parse(sessionStorage.getItem('auth') || 'null');
		if (!stored?.token) {
			dispatch(setUser(null));
			return;
		}

		const savedUser = store.getState().auth.user;
		// The visitor may sign out, and in again, while the server is waking up
		const isSameSession = () => store.getState().auth.user === savedUser;

		authService
			.getProfile()
			.then((profile) => {
				if (!isSameSession()) return;
				const cleanRole = normalizeRole(profile.role);
				dispatch(setUser({ token: stored.token, ...profile, cleanRole }));
			})
			.catch((err: unknown) => {
				if (!isSameSession()) return;
				// A server that is asleep or broken does not end the session
				if (!isRefusal(err)) {
					dispatch(reset());
					return;
				}
				sessionStorage.removeItem('auth');
				sessionStorage.removeItem('userProfile');
				dispatch(setUser(null));
			});
	}, [dispatch, store]);

	return (
		<div className="main-layout">
			<img src="/assets/bg-home.jpg" alt="" className="bg-photo" aria-hidden="true" />
			<Header />
			<main className="main-content">
				<ScrollToTop />
				<ErrorBoundary>
					<Suspense fallback={<PageSkeleton />}>
						<AppRoutes />
					</Suspense>
				</ErrorBoundary>
			</main>
			<Footer />
			<ConnectionStatus />
		</div>
	);
}

export default App;
