import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Notification from '../../components/Notification';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { TableSkeleton } from '../../components/skeletons';
import type { ListPage } from '../../hooks/useListPage';
import { getStatusLabel } from '../../utils/statusLabels';
import AdminTable, { type Column } from './AdminTable';

type AdminListProps<Row extends { id: number }, Status extends string> = {
	list: ListPage<Row, Status>;
	title: string;
	columns: Column<Row>[];
	actions?: (row: Row) => ReactNode;
	isWide?: boolean;
	filter?: { statuses: readonly Status[]; context: 'booking' | 'payment' | 'accommodation' };
	empty: { icon: LucideIcon; title: string };
	/** Next to the filter */
	children?: ReactNode;
};

/** One look for every list of a manager: heading, filter, the four states, table, pages. */
const AdminList = <Row extends { id: number }, Status extends string>({
	list,
	title,
	columns,
	actions,
	isWide,
	filter,
	empty,
	children,
}: AdminListProps<Row, Status>) => {
	const { t } = useTranslation();
	const filterId = useId();

	return (
		<>
			<div className="admin-heading">
				<h1 ref={list.headingRef} tabIndex={-1}>
					{title}
				</h1>
				{filter && (
					<div className="admin-filter">
						<label htmlFor={filterId}>{t('admin.status')}</label>
						<select
							id={filterId}
							value={list.status ?? ''}
							onChange={(e) => list.openStatus(e.target.value)}
						>
							<option value="">{t('admin.all')}</option>
							{filter.statuses.map((known) => (
								<option key={known} value={known}>
									{getStatusLabel(known, t, filter.context).text}
								</option>
							))}
						</select>
					</div>
				)}
				{children}
			</div>

			{list.actionError && (
				<Notification
					message={list.actionError}
					type="danger"
					onClose={list.closeActionError}
					scrollIntoView
				/>
			)}

			<PageState
				isLoading={list.isLoading}
				error={list.loadError}
				onRetry={list.reload}
				isEmpty={list.rows.length === 0}
				skeleton={<TableSkeleton rows={5} columns={4} />}
				empty={
					<EmptyState
						icon={empty.icon}
						title={list.status ? t('admin.nothingWithStatus') : empty.title}
					/>
				}
			>
				{list.reloadError && <ErrorState message={list.reloadError} onRetry={list.reload} />}
				<AdminTable
					name={title}
					columns={columns}
					rows={list.rows}
					savingIds={list.savingIds}
					actions={actions}
					isWide={isWide}
				/>
				<Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.openPage} />
			</PageState>
		</>
	);
};

export default AdminList;
