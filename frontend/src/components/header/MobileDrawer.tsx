import { Building2, ClipboardList, House, LogIn, LogOut, UserPlus, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useSignInState } from '../../hooks/useSignInState';
import SettingsBar from '../SettingsBar';
import NavLinks from './NavLinks';

type MobileDrawerProps = {
	open: boolean;
	adminMode: boolean;
	isAuthenticated: boolean;
	isCustomer: boolean;
	isManager: boolean;
	isSigningOut: boolean;
	onClose: () => void;
	onLogout: () => void;
};

const MobileDrawer = ({
	open,
	adminMode,
	isAuthenticated,
	isCustomer,
	isManager,
	isSigningOut,
	onClose,
	onLogout,
}: MobileDrawerProps) => {
	const { t } = useTranslation();
	const signInState = useSignInState();

	return (
		<div
			id="mobile-drawer"
			className={`drawer ${open ? 'open' : ''} ${adminMode ? 'admin-mode' : ''} ${isManager ? 'nav-long' : ''}`}
			role="dialog"
			aria-modal="true"
			aria-label={t('nav.mobileMenu')}
		>
			<div className={`drawer-content ${open ? 'open' : ''}`}>
				<button
					type="button"
					className="drawer-close"
					aria-label={t('nav.closeMenu')}
					onClick={onClose}
				/>

				{adminMode ? (
					<>
						<h2>{t('nav.adminPanel')}</h2>
						<ul className="drawer-nav">
							<li>
								<NavLink onClick={onClose} to="/admin">
									<House className="nav-icon" /> {t('nav.home')}
								</NavLink>
							</li>
							<li>
								<NavLink onClick={onClose} to="/admin/accommodations">
									<Building2 className="nav-icon" /> {t('nav.accommodations')}
								</NavLink>
							</li>
							<li>
								<NavLink onClick={onClose} to="/admin/bookings">
									<ClipboardList className="nav-icon" /> {t('admin.bookings')}
								</NavLink>
							</li>
							<li>
								<NavLink onClick={onClose} to="/admin/users">
									<Users className="nav-icon" /> {t('admin.users')}
								</NavLink>
							</li>
						</ul>
						<div className="drawer-actions">
							<SettingsBar />
							<NavLink to="/" onClick={onClose} className="btn-primary">
								{t('nav.backToHome')}
							</NavLink>
						</div>
					</>
				) : (
					<>
						<ul className="drawer-nav">
							<NavLinks
								isAuthenticated={isAuthenticated}
								isCustomer={isCustomer}
								isManager={isManager}
								onClick={onClose}
							/>
						</ul>

						{isAuthenticated ? (
							<div className="drawer-actions">
								<SettingsBar />
								<button
									type="button"
									className="btn-primary"
									disabled={isSigningOut}
									onClick={onLogout}
								>
									<LogOut className="nav-icon" /> {t('nav.logout')}
								</button>
							</div>
						) : (
							<div className="drawer-actions">
								<SettingsBar />
								<NavLink onClick={onClose} to="/login" state={signInState} className="btn-primary">
									<LogIn className="nav-icon" /> {t('nav.login')}
								</NavLink>
								<NavLink
									onClick={onClose}
									to="/register"
									state={signInState}
									className="btn-secondary"
								>
									<UserPlus className="nav-icon" /> {t('nav.register')}
								</NavLink>
							</div>
						)}
					</>
				)}
			</div>

			<button
				type="button"
				className="drawer-backdrop"
				onClick={onClose}
				aria-label={t('nav.closeMenu')}
			/>
		</div>
	);
};

export default MobileDrawer;
