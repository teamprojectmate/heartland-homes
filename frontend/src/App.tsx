import { Suspense } from 'react';
import ConnectionStatus from './components/ConnectionStatus';
import ErrorBoundary from './components/ErrorBoundary';
import Footer from './components/Footer';
import Header from './components/Header';
import { PageSkeleton } from './components/skeletons';
import { useSavedSession } from './hooks/useSavedSession';
import { useScrollPlace } from './hooks/useScrollPlace';
import AppRoutes from './routes/AppRoutes';

import './styles/main.scss';

/** The page scrolls inside it, not in the window. */
const getRoot = () => document.getElementById('root');

function App() {
	useSavedSession();
	useScrollPlace('page', getRoot);

	return (
		<div className="main-layout">
			<Header />
			<main className="main-content">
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
