import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ErrorState from '../../components/ErrorState';
import Notification from '../../components/Notification';
import Pagination from '../../components/Pagination';
import { TableSkeleton } from '../../components/skeletons';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useHeadingFocus } from '../../hooks/useHeadingFocus';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useQuestion } from '../../hooks/useQuestion';
import { useUserPages } from '../../hooks/useUserPages';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { removeUser } from '../../store/slices/userSlice';
import { deleteUserQuestion, type Person } from '../../utils/questions';
import AdminTable from '../Admin/AdminTable';
import AdminUserCard from './AdminUserCard';

import '../../styles/components/admin/_admin-users.scss';
import '../../styles/components/admin/_admin-tables.scss';

const AdminUsers = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const {
		items,
		totalPages,
		usersLoading: loading,
		usersError: loadError,
	} = useAppSelector((s) => s.user);
	const { user: currentUser } = useAppSelector((s) => s.auth);

	const isMobile = useIsMobile();
	const { isDemoManager, canManageUser } = useDemoRules();
	const { ask, questionWindow } = useQuestion();

	const { page, openPage, reload } = useUserPages();
	const { headingRef, goToHeading } = useHeadingFocus();
	const handlePageChange = (next: number) => {
		openPage(next);
		goToHeading();
	};

	const [actionError, setActionError] = useState<string | null>(null);

	const handleDeleteUser = async (person: Person) => {
		if (person.id === currentUser?.id || !(await ask(deleteUserQuestion(person, t)))) return;
		const result = await dispatch(removeUser(person.id));
		if (removeUser.rejected.match(result)) {
			setActionError((result.payload as string | undefined) ?? t('admin.updateError'));
			return;
		}
		reload();
	};

	const renderActions = (u: Record<string, unknown>) =>
		u.id !== currentUser?.id &&
		canManageUser(u) && (
			<button
				type="button"
				className="btn-inline btn-danger"
				onClick={() => handleDeleteUser(u as Person)}
				title={t('admin.deleteUser')}
				disabled={loading}
			>
				<Trash2 />
				{t('common.delete')}
			</button>
		);

	if (loadError) return <ErrorState message={loadError} onRetry={reload} />;
	// The people stay on the page while the next ones are loading
	if (loading && items.length === 0) return <TableSkeleton />;

	const columns = [
		{ key: 'id', label: 'ID' },
		{ key: 'email', label: t('auth.email') },
		{ key: 'firstName', label: t('auth.firstName') },
		{ key: 'lastName', label: t('auth.lastName') },
		{
			key: 'role',
			label: t('admin.role'),
			render: (u: Record<string, unknown>) => (
				<span>{u.role === 'MANAGER' ? t('roles.manager') : t('roles.customer')}</span>
			),
		},
	];

	return (
		<div className="container admin-page-container">
			<h1 ref={headingRef} tabIndex={-1} className="section-heading text-center">
				{t('admin.users')}
			</h1>
			{actionError && (
				<Notification message={actionError} type="danger" onClose={() => setActionError(null)} />
			)}

			{isMobile ? (
				<div className="admin-users-cards">
					{items.map((u) => (
						<AdminUserCard
							key={u.id as number}
							user={u as Person}
							onDelete={handleDeleteUser}
							isLoading={loading}
						/>
					))}
				</div>
			) : (
				<AdminTable
					columns={columns}
					data={items}
					actions={isDemoManager ? undefined : renderActions}
				/>
			)}

			<Pagination
				page={page}
				totalPages={totalPages}
				onPageChange={handlePageChange}
				isLoading={loading}
			/>
			{questionWindow}
		</div>
	);
};

export default AdminUsers;
