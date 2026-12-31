import { useCallback, useEffect, useState } from 'react';
import { useAppDispatch } from '../store/hooks';
import { clearUsers, fetchUsers } from '../store/slices/userSlice';

/** Loads the open page of people into the store, and clears it when the list is closed. */
export const useUserPages = () => {
	const dispatch = useAppDispatch();
	// An object, so that the same page can be asked for again
	const [request, setRequest] = useState({ page: 0 });

	useEffect(() => {
		const load = async () => {
			const result = await dispatch(fetchUsers(request.page));
			if (!fetchUsers.fulfilled.match(result)) return;
			const { items, totalPages } = result.payload;
			if (items.length > 0 || request.page === 0) return;
			// The people of this page were deleted, and the page with them: the last one that is left opens
			const last = Math.max(Math.min(request.page, totalPages) - 1, 0);
			setRequest((now) => (now === request ? { page: last } : now));
		};
		load();
	}, [dispatch, request]);

	useEffect(
		() => () => {
			dispatch(clearUsers());
		},
		[dispatch],
	);

	const openPage = useCallback((page: number) => setRequest({ page }), []);
	// Another page may be open by now: that one is read again
	const reload = useCallback(() => setRequest((now) => ({ ...now })), []);

	return { page: request.page, openPage, reload };
};
