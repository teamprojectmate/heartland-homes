import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

const TABS = [
	{ to: '/admin/accommodations', name: 'admin.accommodations' },
	{ to: '/admin/bookings', name: 'admin.bookings' },
	{ to: '/admin/payments', name: 'admin.payments' },
	{ to: '/admin/users', name: 'admin.users' },
];

const AdminLayout = () => {
	const { t, i18n } = useTranslation();
	const { pathname } = useLocation();

	// On a phone the row is longer than the screen. Only the row moves: `scrollIntoView` of the tab
	// would move the page too, and «Back» would lose its place
	const rowRef = useRef<HTMLDivElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another tab, or longer words, is the reason to move
	useEffect(() => {
		const row = rowRef.current;
		const tab = row?.querySelector<HTMLElement>('.active');
		if (!row || !tab) return;
		row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
	}, [pathname, i18n.language]);

	return (
		<>
			<nav className="admin-tabs" aria-label={t('admin.panelTitle')}>
				<div className="admin-tabs-row" ref={rowRef}>
					{TABS.map(({ to, name }) => (
						<NavLink key={to} to={to}>
							{t(name)}
						</NavLink>
					))}
				</div>
			</nav>
			<div className="admin-page">
				<Outlet />
			</div>
		</>
	);
};

export default AdminLayout;
