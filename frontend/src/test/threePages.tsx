import { Route, Routes } from 'react-router-dom';
import { getAccommodationById } from '../api/accommodations/accommodationService';
import ErrorState from '../components/ErrorState';
import { useLoadById } from '../hooks/useLoadById';
import Login from '../pages/Auth/Login';
import ProtectedRoute from '../pages/Auth/ProtectedRoute';

const Listing = () => {
	const { data, error, load } = useLoadById(getAccommodationById, 7);
	if (error) return <ErrorState message="Listing failed" onRetry={load} />;
	return <p>{data ? `listing for ${data.name}` : 'loading'}</p>;
};

/** Three pages stand for the whole site: a public one, a closed one and the real sign-in. */
const ThreePages = () => (
	<Routes>
		<Route path="/" element={<p>home</p>} />
		<Route path="/listing" element={<Listing />} />
		<Route path="/login" element={<Login />} />
		<Route
			path="/closed"
			element={
				<ProtectedRoute>
					<p>closed page</p>
					<input aria-label="draft" />
				</ProtectedRoute>
			}
		/>
	</Routes>
);

export default ThreePages;
