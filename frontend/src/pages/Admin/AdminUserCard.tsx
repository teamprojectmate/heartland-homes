import { CircleQuestionMark, type LucideIcon, Trash2, User, UserCog } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import IconBadge from '../../components/IconBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useAppSelector } from '../../store/hooks';

const roleBadgeConfig: Record<string, { i18nKey: string; icon: LucideIcon }> = {
	MANAGER: { i18nKey: 'roles.manager', icon: UserCog },
	CUSTOMER: { i18nKey: 'roles.customer', icon: User },
};

type AdminUserCardProps = {
	user: {
		id: number;
		firstName: string;
		lastName?: string;
		email: string;
		role?: string;
		isDemo?: boolean;
	};
	onDelete: (id: number) => void;
	isLoading?: boolean;
};

const AdminUserCard = ({ user, onDelete, isLoading = false }: AdminUserCardProps) => {
	const { t } = useTranslation();
	const { user: currentUser } = useAppSelector((s) => s.auth);
	const { canManageUser } = useDemoRules();

	const config = roleBadgeConfig[user.role?.toUpperCase() || ''];
	const role = config
		? { label: t(config.i18nKey), icon: config.icon }
		: { label: user.role || t('roles.unknown'), icon: CircleQuestionMark };

	return (
		<div className="admin-user-card">
			<div className="user-card-content">
				<div className="card-header">
					<h3 className="user-name">
						{user.firstName} {user.lastName || ''}
					</h3>
					<IconBadge icon={role.icon}>{role.label}</IconBadge>
				</div>

				<p className="user-email">{user.email}</p>
			</div>

			{user.id !== currentUser?.id && canManageUser(user) && (
				<div className="card-actions">
					<button
						type="button"
						className="btn-inline btn-danger"
						onClick={() => onDelete(user.id)}
						disabled={isLoading}
					>
						<Trash2 />
						{t('common.delete')}
					</button>
				</div>
			)}
		</div>
	);
};

export default AdminUserCard;
