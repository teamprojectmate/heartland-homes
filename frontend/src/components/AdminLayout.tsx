import { Building2, ClipboardList, CreditCard, House, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logout } from '../store/slices/authSlice';

const AdminLayout = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const { user, isSigningOut } = useAppSelector((state) => state.auth);

	return (
		<div className="admin-layout">
			<aside className="admin-sidebar">
				<div className="admin-brand">Heartland Admin</div>
				<nav>
					<ul>
						<li>
							<Link to="/admin">
								<House className="icon" /> {t('nav.home')}
							</Link>
						</li>
						<li>
							<Link to="/admin/accommodations">
								<Building2 className="icon" /> {t('admin.accommodations')}
							</Link>
						</li>
						<li>
							<Link to="/admin/bookings">
								<ClipboardList className="icon" /> {t('admin.bookings')}
							</Link>
						</li>
						<li>
							<Link to="/admin/payments">
								<CreditCard className="icon" /> {t('admin.payments')}
							</Link>
						</li>
						<li>
							<Link to="/admin/users">
								<Users className="icon" /> {t('admin.users')}
							</Link>
						</li>
					</ul>
				</nav>
			</aside>

			<main className="admin-content">
				<header className="admin-header">
					<h2>{t('admin.panelTitle')}</h2>
					<div className="admin-user-actions">
						<span className="admin-user">{user?.email}</span>
						<button
							type="button"
							className="btn-logout"
							disabled={isSigningOut}
							onClick={() => dispatch(logout())}
						>
							{t('nav.logout')}
						</button>
					</div>
				</header>
				<div className="admin-main">
					<Outlet />
				</div>
			</main>
		</div>
	);
};

export default AdminLayout;
