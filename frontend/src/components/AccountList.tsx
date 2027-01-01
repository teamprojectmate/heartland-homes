import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ListPage } from '../hooks/useListPage';
import EmptyState from './EmptyState';
import PageState from './PageState';
import Pagination from './Pagination';
import { RowsSkeleton } from './skeletons';

type AccountListProps<Row extends { id: number }> = {
	list: ListPage<Row, never>;
	title: string;
	empty: { icon: LucideIcon; title: string; description: string };
	hasLowRows?: boolean;
	children: (row: Row) => ReactNode;
};

/** One look for the lists of a guest: heading, the four states, cards one under another, pages. */
const AccountList = <Row extends { id: number }>({
	list,
	title,
	empty,
	hasLowRows,
	children,
}: AccountListProps<Row>) => {
	const { t } = useTranslation();

	return (
		<div className="account-page">
			<h1 ref={list.headingRef} tabIndex={-1}>
				{title}
			</h1>
			<PageState
				isLoading={list.isLoading}
				error={list.loadError}
				onRetry={list.retry}
				isEmpty={list.rows.length === 0}
				skeleton={<RowsSkeleton isLow={hasLowRows} />}
				empty={
					<EmptyState
						{...empty}
						actionLabel={t('accommodations.browseAll')}
						actionTo="/accommodations"
					/>
				}
			>
				<ul className="account-rows">
					{list.rows.map((row) => (
						<li key={row.id}>{children(row)}</li>
					))}
				</ul>
				<Pagination page={list.page} totalPages={list.totalPages} onPageChange={list.openPage} />
			</PageState>
		</div>
	);
};

export default AccountList;
