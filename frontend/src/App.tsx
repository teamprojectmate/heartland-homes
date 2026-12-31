import { Suspense } from 'react';
import ConnectionStatus from './components/ConnectionStatus';
import ErrorBoundary from './components/ErrorBoundary';
import Footer from './components/Footer';
import Header from './components/Header';
import ScrollToTop from './components/ScrollToTop';
import { PageSkeleton } from './components/skeletons';
import { useSavedSession } from './hooks/useSavedSession';
import AppRoutes from './routes/AppRoutes';

import './styles/main.scss';

function App() {
	useSavedSession();

	return (
		<div className="main-layout">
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
