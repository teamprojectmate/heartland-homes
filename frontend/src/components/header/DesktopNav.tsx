import { LogIn, LogOut, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useSignInState } from '../../hooks/useSignInState';
import SettingsBar from '../SettingsBar';
import NavLinks from './NavLinks';

type DesktopNavProps = {
	isAuthenticated: boolean;
	isCustomer: boolean;
	isManager: boolean;
	onLogout: () => void;
};

const DesktopNav = ({ isAuthenticated, isCustomer, isManager, onLogout }: DesktopNavProps) => {
	const { t } = useTranslation();
	const signInState = useSignInState();

	return (
		<nav className="nav-desktop" aria-label={t('nav.mainNav')}>
			<ul>
				<NavLinks isAuthenticated={isAuthenticated} isCustomer={isCustomer} isManager={isManager} />
			</ul>

			{isAuthenticated ? (
				<div className="nav-actions">
					<SettingsBar />
					<button type="button" className="btn-chip logout" onClick={onLogout}>
						<LogOut className="nav-icon" /> {t('nav.logout')}
					</button>
				</div>
			) : (
				<div className="nav-actions">
					<SettingsBar />
					<NavLink to="/login" state={signInState} className="btn-chip primary">
						<LogIn className="nav-icon" /> {t('nav.login')}
					</NavLink>
					<NavLink to="/register" state={signInState} className="btn-chip secondary">
						<UserPlus className="nav-icon" /> {t('nav.register')}
					</NavLink>
				</div>
			)}
		</nav>
	);
};

export default DesktopNav;
