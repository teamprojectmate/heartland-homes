import { type ComponentType, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes } from 'react-router-dom';
import PageWrapper from '../components/PageWrapper';
import Login from '../pages/Auth/Login';
import ProtectedRoute from '../pages/Auth/ProtectedRoute';
import Register from '../pages/Auth/Register';

// ── Lazy-loaded pages ────────────────────────────────────────────────

// Public
const Home = lazy(() => import('../pages/Home'));
const Accommodations = lazy(() => import('../pages/Accommodations/Accommodations'));
const AccommodationDetails = lazy(() => import('../pages/Accommodations/AccommodationDetails'));

// User
const Profile = lazy(() => import('../pages/User/Profile'));
const MyBookings = lazy(() => import('../pages/User/MyBookings'));
const BookingDetails = lazy(() => import('../pages/BookingDetails'));
const Payment = lazy(() => import('../pages/User/Payment'));
const PaymentSuccess = lazy(() => import('../pages/User/PaymentSuccess'));
const PaymentCancel = lazy(() => import('../pages/User/PaymentCancel'));
const PaymentsList = lazy(() => import('../pages/User/PaymentsList'));

// Accommodations management (CUSTOMER + MANAGER)
const CreateAccommodation = lazy(() => import('../pages/Accommodations/CreateAccommodation'));
const MyAccommodations = lazy(() => import('../pages/Accommodations/MyAccommodations'));
const EditMyAccommodation = lazy(() => import('../pages/Accommodations/EditMyAccommodation'));

// Admin (MANAGER only)
const AdminLayout = lazy(() => import('../components/AdminLayout'));
const AdminReview = lazy(() => import('../pages/Admin/AdminReview'));
const AdminListing = lazy(() => import('../pages/Admin/AdminListing'));
const AdminAccommodations = lazy(() => import('../pages/Admin/AdminAccommodations'));
const AdminEditAccommodation = lazy(() => import('../pages/Admin/AdminEditAccommodation'));
const AdminBookings = lazy(() => import('../pages/Admin/AdminBookings'));
const AdminBookingDetails = lazy(() => import('../pages/Admin/AdminBookingDetails'));
const AdminUsers = lazy(() => import('../pages/Admin/AdminUsers'));
const AdminPayments = lazy(() => import('../pages/Admin/AdminPayments'));

// Info pages
const FAQ = lazy(() => import('../pages/Info/FAQ'));
const Support = lazy(() => import('../pages/Info/Support'));
const About = lazy(() => import('../pages/Info/About'));
const OffersPage = lazy(() => import('../pages/Info/OffersPage'));
const Terms = lazy(() => import('../pages/Info/Terms'));
const Privacy = lazy(() => import('../pages/Info/Privacy'));
const Popular = lazy(() => import('../pages/Info/Popular'));
const Partners = lazy(() => import('../pages/Info/Partners'));
const Cookies = lazy(() => import('../pages/Info/Cookies'));

const NotFound = lazy(() => import('../pages/NotFound'));

// ── Routes ───────────────────────────────────────────────────────────

type PageRoute = {
	path: string;
	/** Translation key of the browser tab title */
	title: string;
	Page: ComponentType;
};

const PUBLIC_PAGES: PageRoute[] = [
	{ path: '/', title: 'pages.home', Page: Home },
	{ path: '/accommodations', title: 'pages.allAccommodations', Page: Accommodations },
	{ path: '/accommodations/:id', title: 'pages.accommodationDetails', Page: AccommodationDetails },
	{ path: '/login', title: 'pages.login', Page: Login },
	{ path: '/register', title: 'pages.register', Page: Register },
	{ path: '/faq', title: 'pages.faq', Page: FAQ },
	{ path: '/support', title: 'pages.contactUs', Page: Support },
	{ path: '/about', title: 'pages.aboutUs', Page: About },
	{ path: '/offers', title: 'pages.offersDiscounts', Page: OffersPage },
	{ path: '/popular', title: 'pages.popularDestinations', Page: Popular },
	{ path: '/partners', title: 'pages.partners', Page: Partners },
	{ path: '/terms', title: 'pages.termsOfUse', Page: Terms },
	{ path: '/privacy', title: 'pages.privacyPolicy', Page: Privacy },
	{ path: '/cookies', title: 'pages.cookies', Page: Cookies },
	{ path: '*', title: 'pages.notFound', Page: NotFound },
];

const SIGNED_IN_PAGES: PageRoute[] = [
	{ path: '/my-bookings', title: 'pages.myBookings', Page: MyBookings },
	{ path: '/my-bookings/:id', title: 'pages.bookingDetails', Page: BookingDetails },
	{ path: '/profile', title: 'pages.myProfile', Page: Profile },
	{ path: '/payment/:bookingId', title: 'pages.payment', Page: Payment },
	{ path: '/payments/success', title: 'pages.paymentResult', Page: PaymentSuccess },
	{ path: '/payment-success', title: 'pages.paymentResult', Page: PaymentSuccess },
	{ path: '/payments/cancel', title: 'pages.payment', Page: PaymentCancel },
	{ path: '/payment-cancel', title: 'pages.payment', Page: PaymentCancel },
	{ path: '/my-payments', title: 'pages.myPayments', Page: PaymentsList },
];

const CUSTOMER_AND_MANAGER_PAGES: PageRoute[] = [
	{ path: '/accommodations/new', title: 'pages.createAccommodation', Page: CreateAccommodation },
	{ path: '/my-accommodations', title: 'pages.myAccommodations', Page: MyAccommodations },
	{
		path: '/my-accommodations/edit/:id',
		title: 'pages.editMyAccommodation',
		Page: EditMyAccommodation,
	},
];

const MANAGER_PAGES: PageRoute[] = [
	{ path: 'review', title: 'admin.waiting', Page: AdminReview },
	{ path: 'review/:id', title: 'pages.accommodationDetails', Page: AdminListing },
	{ path: 'accommodations', title: 'admin.accommodations', Page: AdminAccommodations },
	{ path: 'accommodations/:id', title: 'pages.accommodationDetails', Page: AdminListing },
	{
		path: 'accommodations/edit/:id',
		title: 'accommodations.adminEditTitle',
		Page: AdminEditAccommodation,
	},
	{ path: 'bookings', title: 'admin.bookings', Page: AdminBookings },
	{ path: 'bookings/:id', title: 'pages.bookingDetails', Page: AdminBookingDetails },
	{ path: 'users', title: 'admin.users', Page: AdminUsers },
	{ path: 'payments', title: 'admin.payments', Page: AdminPayments },
	{ path: '*', title: 'pages.notFound', Page: NotFound },
];

const AppRoutes = () => {
	const { t } = useTranslation();

	const renderPage = ({ title, Page }: PageRoute) => (
		<PageWrapper title={t(title)}>
			<Page />
		</PageWrapper>
	);

	return (
		<Routes>
			{PUBLIC_PAGES.map((route) => (
				<Route key={route.path} path={route.path} element={renderPage(route)} />
			))}

			{SIGNED_IN_PAGES.map((route) => (
				<Route
					key={route.path}
					path={route.path}
					element={<ProtectedRoute>{renderPage(route)}</ProtectedRoute>}
				/>
			))}

			{CUSTOMER_AND_MANAGER_PAGES.map((route) => (
				<Route
					key={route.path}
					path={route.path}
					element={
						<ProtectedRoute requiredRole={['CUSTOMER', 'MANAGER']}>
							{renderPage(route)}
						</ProtectedRoute>
					}
				/>
			))}

			{/* Admin pages (MANAGER only) share one layout */}
			<Route
				path="/admin/*"
				element={
					<ProtectedRoute requiredRole="MANAGER">
						<AdminLayout />
					</ProtectedRoute>
				}
			>
				<Route index element={<Navigate to="review" replace />} />
				{MANAGER_PAGES.map((route) => (
					<Route key={route.path} path={route.path} element={renderPage(route)} />
				))}
			</Route>
		</Routes>
	);
};

export default AppRoutes;
