import { Building2, ClipboardList, CreditCard, Users } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAppSelector } from '../../store/hooks';
import '../../styles/components/admin/_admin-dashboard.scss';

const AdminDashboard = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { user } = useAppSelector((state) => state.auth);

	useEffect(() => {
		if (!user || user.cleanRole !== 'MANAGER') {
			navigate('/');
		}
	}, [user, navigate]);

	return (
		<div className="container page admin-dashboard">
			<div className="dashboard-grid mt-5">
				<Link to="/admin/accommodations" className="dashboard-card fade-in">
					<Building2 className="dashboard-icon" />
					<h3>{t('admin.accommodations')}</h3>
					<p>{t('admin.manageObjects')}</p>
				</Link>

				<Link to="/admin/bookings" className="dashboard-card fade-in delay-1">
					<ClipboardList className="dashboard-icon" />
					<h3>{t('admin.bookings')}</h3>
					<p>{t('admin.viewConfirmBookings')}</p>
				</Link>

				<Link to="/admin/payments" className="dashboard-card fade-in delay-2">
					<CreditCard className="dashboard-icon" />
					<h3>{t('admin.payments')}</h3>
					<p>{t('admin.viewManagePayments')}</p>
				</Link>

				<Link to="/admin/users" className="dashboard-card fade-in delay-3">
					<Users className="dashboard-icon" />
					<h3>{t('admin.users')}</h3>
					<p>{t('admin.manageAccess')}</p>
				</Link>
			</div>
		</div>
	);
};

export default AdminDashboard;
