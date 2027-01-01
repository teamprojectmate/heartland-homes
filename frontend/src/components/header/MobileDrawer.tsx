import { LogIn, LogOut, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useSignInState } from '../../hooks/useSignInState';
import SettingsBar from '../SettingsBar';
import NavLinks from './NavLinks';

type MobileDrawerProps = {
	open: boolean;
	isAuthenticated: boolean;
	isCustomer: boolean;
	isManager: boolean;
	isSigningOut: boolean;
	onClose: () => void;
	onLogout: () => void;
};

const MobileDrawer = ({
	open,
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
			className={`drawer ${open ? 'open' : ''} ${isManager ? 'nav-long' : ''}`}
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
						<NavLink onClick={onClose} to="/register" state={signInState} className="btn-secondary">
							<UserPlus className="nav-icon" /> {t('nav.register')}
						</NavLink>
					</div>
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
