import { Building2, ClipboardList, CreditCard, House, User, UserCog } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';

type NavLinksProps = {
	isAuthenticated: boolean;
	isCustomer: boolean;
	isManager: boolean;
	onClick?: () => void;
};

const NavLinks = ({ isAuthenticated, isCustomer, isManager, onClick }: NavLinksProps) => {
	const { t } = useTranslation();

	return (
		<>
			<li>
				<NavLink to="/" end className="nav-link" onClick={onClick}>
					<House className="nav-icon" /> {t('nav.home')}
				</NavLink>
			</li>
			{isAuthenticated && (
				<>
					<li>
						<NavLink to="/my-bookings" className="nav-link" onClick={onClick}>
							<ClipboardList className="nav-icon" /> {t('nav.myBookings')}
						</NavLink>
					</li>
					<li>
						<NavLink to="/my-payments" className="nav-link" onClick={onClick}>
							<CreditCard className="nav-icon" /> {t('nav.myPayments')}
						</NavLink>
					</li>
					{(isCustomer || isManager) && (
						<li>
							<NavLink to="/my-accommodations" className="nav-link" onClick={onClick}>
								<Building2 className="nav-icon" /> {t('nav.myAccommodations')}
							</NavLink>
						</li>
					)}
					{isManager && (
						<li>
							<NavLink to="/admin" className="nav-link" onClick={onClick}>
								<UserCog className="nav-icon" /> {t('nav.adminPanel')}
							</NavLink>
						</li>
					)}
					<li>
						<NavLink to="/profile" className="nav-link" onClick={onClick}>
							<User className="nav-icon" /> {t('nav.profile')}
						</NavLink>
					</li>
				</>
			)}
		</>
	);
};

export default NavLinks;
