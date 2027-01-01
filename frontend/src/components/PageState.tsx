import type { ReactNode } from 'react';
import ErrorState from './ErrorState';

type PageStateProps = {
	isLoading: boolean;
	error: string | null;
	onRetry: () => void;
	isEmpty: boolean;
	skeleton: ReactNode;
	empty: ReactNode;
	children: ReactNode;
};

/** One of the four states of a page with data: loading, error, nothing to show, the data. */
const PageState = ({
	isLoading,
	error,
	onRetry,
	isEmpty,
	skeleton,
	empty,
	children,
}: PageStateProps) => {
	if (isLoading) return skeleton;
	if (error) return <ErrorState message={error} onRetry={onRetry} />;
	return isEmpty ? empty : children;
};

export default PageState;
