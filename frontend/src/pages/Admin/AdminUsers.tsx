import {
	CircleQuestionMark,
	type LucideIcon,
	UserCog,
	User as UserIcon,
	Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { deleteUser, getAllUsers } from '../../api/user/userService';
import IconBadge from '../../components/IconBadge';
import { useDemoRules } from '../../hooks/useDemoRules';
import { PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import { useQuestion } from '../../hooks/useQuestion';
import { useAppSelector } from '../../store/hooks';
import type { User } from '../../types';
import { deleteUserQuestion } from '../../utils/questions';
import { normalizeRole } from '../../utils/roles';
import AdminList from './AdminList';
import type { Column } from './AdminTable';

const ROLES: Record<string, { name: string; icon: LucideIcon }> = {
	MANAGER: { name: 'roles.manager', icon: UserCog },
	CUSTOMER: { name: 'roles.customer', icon: UserIcon },
};
const FAILED = { load: 'Failed to load users', remove: 'Failed to delete user' };

const fetchPage = ({ page }: { page: number }, signal: AbortSignal) =>
	getAllUsers({ page, size: PAGE_SIZE }, signal);

const RoleBadge = ({ user }: { user: User }) => {
	const { t } = useTranslation();
	const role = normalizeRole(user.role ?? '');
	const known = ROLES[role];
	return (
		<IconBadge icon={known?.icon ?? CircleQuestionMark}>
			{known ? t(known.name) : role || t('roles.unknown')}
		</IconBadge>
	);
};

const AdminUsers = () => {
	const { t } = useTranslation();
	const currentUser = useAppSelector((state) => state.auth.user);
	const { isDemoManager, canManageUser } = useDemoRules();
	const { ask, questionWindow } = useQuestion();
	const list = useListPage<User>({ fetchPage, failed: FAILED });

	const handleDelete = async (user: User) => {
		if (await ask(deleteUserQuestion(user, t))) list.remove(user.id, () => deleteUser(user.id));
	};

	const columns: Column<User>[] = [
		{
			key: 'name',
			label: t('admin.userName'),
			kind: 'title',
			render: ({ firstName, lastName }) => [firstName, lastName].filter(Boolean).join(' '),
		},
		{ key: 'email', label: t('admin.email'), kind: 'long', render: ({ email }) => email },
		{ key: 'role', label: t('admin.role'), render: (user) => <RoleBadge user={user} /> },
	];

	return (
		<>
			<AdminList
				list={list}
				title={t('admin.users')}
				columns={columns}
				empty={{ icon: Users, title: t('common.noData') }}
				actions={
					isDemoManager
						? undefined
						: (user) =>
								user.id !== currentUser?.id &&
								canManageUser(user) && (
									<button type="button" className="btn-danger" onClick={() => handleDelete(user)}>
										{t('common.delete')}
									</button>
								)
				}
			/>
			{questionWindow}
		</>
	);
};

export default AdminUsers;
