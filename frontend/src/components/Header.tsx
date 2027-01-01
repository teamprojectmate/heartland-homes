import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { clearSignOutError, logout, selectIsSignedIn } from '../store/slices/authSlice';
import { mayLeaveForm } from '../utils/unsavedForm';

import '../styles/components/header/_index.scss';
import '../styles/components/_buttons.scss';
import DesktopNav from './header/DesktopNav';
import MobileDrawer from './header/MobileDrawer';
import Notification from './Notification';

// The same widths as in the `full-nav` mixin
const FULL_NAV_WIDTH = 1024;
const FULL_NAV_WIDTH_MANAGER = 1280;

const Header = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const { pathname } = useLocation();

	const isAuthenticated = useAppSelector(selectIsSignedIn);
	const { user, isSigningOut, signOutError } = useAppSelector((s) => s.auth);
	const [open, setOpen] = useState(false);

	const userRole = user?.cleanRole || (Array.isArray(user?.roles) ? user.roles[0] : user?.role);
	const isManager = userRole === 'MANAGER';
	const isCustomer = userRole === 'CUSTOMER';

	const handleLogout = async () => {
		setOpen(false);
		if (!(await mayLeaveForm())) return;
		const result = await dispatch(logout());
		if (logout.fulfilled.match(result)) navigate('/login');
	};

	/** The same page does not move by itself, and the logo would do nothing. */
	const goToTop = () => {
		if (pathname === '/') document.getElementById('root')?.scrollTo(0, 0);
	};

	const closeDrawer = () => {
		setOpen(false);
	};

	useEffect(() => {
		document.body.classList.toggle('no-scroll', open);
		return () => document.body.classList.remove('no-scroll');
	}, [open]);

	useEffect(() => {
		const fullNavWidth = isManager ? FULL_NAV_WIDTH_MANAGER : FULL_NAV_WIDTH;
		const handleResize = () => {
			if (window.innerWidth >= fullNavWidth) {
				setOpen(false);
			}
		};
		window.addEventListener('resize', handleResize);
		return () => window.removeEventListener('resize', handleResize);
	}, [isManager]);

	return (
		<>
			<header className="main-header">
				<div className="container header-container">
					<Link className="brand" to="/" aria-label="Heartland Homes" onClick={goToTop}>
						<img src="/icon.svg" alt="" width="32" height="32" />
						<span>Heartland Homes</span>
					</Link>

					<DesktopNav
						isAuthenticated={isAuthenticated}
						isCustomer={isCustomer}
						isManager={isManager}
						isSigningOut={isSigningOut}
						onLogout={handleLogout}
					/>

					<button
						type="button"
						className={`burger ${open ? 'open' : ''} ${isManager ? 'nav-long' : ''}`}
						aria-label={t('nav.menu')}
						aria-controls="mobile-drawer"
						aria-expanded={open}
						onClick={() => setOpen((v) => !v)}
					>
						<span />
						<span />
						<span />
					</button>
				</div>
			</header>

			{signOutError && (
				<div className="fixed-bottom-right">
					<Notification
						message={signOutError}
						type="danger"
						onClose={() => dispatch(clearSignOutError())}
					/>
				</div>
			)}

			<MobileDrawer
				open={open}
				isAuthenticated={isAuthenticated}
				isCustomer={isCustomer}
				isManager={isManager}
				isSigningOut={isSigningOut}
				onClose={closeDrawer}
				onLogout={handleLogout}
			/>
		</>
	);
};

export default Header;
