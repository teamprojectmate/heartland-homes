// biome-ignore-all lint/a11y/noRedundantRoles: a table that CSS turns into cards loses its own roles

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type Column<Row> = {
	key: string;
	label: string;
	/** On a phone a row is a card: its photo and its title stand first and have no label */
	kind?: 'photo' | 'title' | 'number' | 'long';
	render: (row: Row) => ReactNode;
};

type AdminTableProps<Row> = {
	/** What the table is about, for a screen reader */
	name: string;
	columns: Column<Row>[];
	rows: Row[];
	/** Rows whose action has no answer yet */
	savingIds: readonly number[];
	actions?: (row: Row) => ReactNode;
	/** Many columns: it needs more place before it is a table */
	isWide?: boolean;
};

/**
 * One markup for all widths. The cards of a phone are made in CSS, and a browser then no longer
 * sees a table in it: that is why the roles are written.
 */
const AdminTable = <Row extends { id: number }>({
	name,
	columns,
	rows,
	savingIds,
	actions,
	isWide,
}: AdminTableProps<Row>) => {
	const { t } = useTranslation();

	return (
		<div className="list-table-place">
			<table className={isWide ? 'list-table wide' : 'list-table'} role="table" aria-label={name}>
				<thead role="rowgroup">
					<tr role="row">
						{columns.map(({ key, label, kind }) => (
							<th key={key} scope="col" className={kind}>
								{label}
							</th>
						))}
						{actions && (
							<th scope="col" className="actions">
								{t('admin.actions')}
							</th>
						)}
					</tr>
				</thead>
				<tbody role="rowgroup">
					{rows.map((row) => (
						<tr key={row.id} role="row" aria-busy={savingIds.includes(row.id)}>
							{columns.map(({ key, label, kind, render }) => (
								<td key={key} role="cell" className={kind} data-label={label}>
									<div>{render(row)}</div>
								</td>
							))}
							{actions && (
								<td role="cell" className="actions">
									<div>{actions(row)}</div>
								</td>
							)}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
};

export default AdminTable;
