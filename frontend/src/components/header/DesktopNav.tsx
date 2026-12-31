import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useSignInState } from '../../hooks/useSignInState';
import SettingsBar from '../SettingsBar';
import NavLinks from './NavLinks';

type DesktopNavProps = {
	isAuthenticated: boolean;
	isCustomer: boolean;
	isManager: boolean;
	isSigningOut: boolean;
	onLogout: () => void;
};

const DesktopNav = ({
	isAuthenticated,
	isCustomer,
	isManager,
	isSigningOut,
	onLogout,
}: DesktopNavProps) => {
	const { t } = useTranslation();
	const signInState = useSignInState();

	return (
		<nav className={`nav-desktop ${isManager ? 'nav-long' : ''}`} aria-label={t('nav.mainNav')}>
			<ul>
				<NavLinks isAuthenticated={isAuthenticated} isCustomer={isCustomer} isManager={isManager} />
			</ul>

			{isAuthenticated ? (
				<div className="nav-actions">
					<SettingsBar />
					<button type="button" className="nav-link" disabled={isSigningOut} onClick={onLogout}>
						{t('nav.logout')}
					</button>
				</div>
			) : (
				<div className="nav-actions">
					<SettingsBar />
					<NavLink to="/login" state={signInState} className="nav-link">
						{t('nav.login')}
					</NavLink>
					<NavLink to="/register" state={signInState} className="btn-primary">
						{t('nav.register')}
					</NavLink>
				</div>
			)}
		</nav>
	);
};

export default DesktopNav;
