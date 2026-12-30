import { Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ErrorState from '../../components/ErrorState';
import Notification from '../../components/Notification';
import Pagination from '../../components/Pagination';
import { TableSkeleton } from '../../components/skeletons';
import { useDemoRules } from '../../hooks/useDemoRules';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useUserPages } from '../../hooks/useUserPages';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { removeUser } from '../../store/slices/userSlice';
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

	const { page, openPage, reload } = useUserPages();
	const headingRef = useRef<HTMLHeadingElement>(null);
	const handlePageChange = (next: number) => {
		openPage(next);
		// The buttons are at the bottom: without this the visitor stays at the end of the new page
		headingRef.current?.scrollIntoView();
		// The pressed button is off while the page is loading and would lose the keyboard
		headingRef.current?.focus({ preventScroll: true });
	};

	const [actionError, setActionError] = useState<string | null>(null);

	const handleDeleteUser = async (id: number) => {
		if (id === currentUser?.id || !window.confirm(t('admin.deleteUser'))) return;
		const result = await dispatch(removeUser(id));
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
				onClick={() => handleDeleteUser(u.id as number)}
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
							user={
								u as unknown as {
									id: number;
									firstName: string;
									lastName?: string;
									email: string;
									role?: string;
									isDemo?: boolean;
								}
							}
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
		</div>
	);
};

export default AdminUsers;
