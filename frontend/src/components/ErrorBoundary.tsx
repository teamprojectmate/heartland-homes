import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import ErrorState from './ErrorState';

const ErrorScreen = () => {
	const { t } = useTranslation();
	return (
		// React remembers a file that did not load, so only a reload asks for it again
		<ErrorState message={t('common.unexpectedError')} onRetry={() => window.location.reload()}>
			<a href="/" className="btn btn-outline">
				{t('common.goHome')}
			</a>
		</ErrorState>
	);
};

type BoundaryProps = { address: string; children: ReactNode };
type BoundaryState = { hasError: boolean };

class Boundary extends Component<BoundaryProps, BoundaryState> {
	state: BoundaryState = { hasError: false };

	static getDerivedStateFromError(): BoundaryState {
		return { hasError: true };
	}

	componentDidUpdate(before: BoundaryProps) {
		if (this.state.hasError && before.address !== this.props.address) {
			this.setState({ hasError: false });
		}
	}

	render() {
		return this.state.hasError ? <ErrorScreen /> : this.props.children;
	}
}

/** Shows a message in place of a broken page until another address opens. */
const ErrorBoundary = ({ children }: { children: ReactNode }) => (
	<Boundary address={useLocation().key}>{children}</Boundary>
);

export default ErrorBoundary;
