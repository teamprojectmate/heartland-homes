import { type RefObject, useEffect, useRef } from 'react';

/** False after the component is closed: a late answer must not act for a person who has moved on. */
export const useIsOpenRef = (): RefObject<boolean> => {
	const isOpenRef = useRef(false);

	useEffect(() => {
		isOpenRef.current = true;
		return () => {
			isOpenRef.current = false;
		};
	}, []);

	return isOpenRef;
};
