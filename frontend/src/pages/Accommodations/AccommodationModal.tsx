import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useModalWindow } from '../../hooks/useModalWindow';
import '../../styles/components/accommodation/_accommodation-modal.scss';

type AccommodationModalProps = {
	onClose: () => void;
	children: ReactNode;
};

const AccommodationModal = ({ onClose, children }: AccommodationModalProps) => {
	const { t } = useTranslation();
	const modal = useModalWindow(onClose);

	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: for the keyboard the browser closes it with Escape
		<dialog
			{...modal}
			className="accommodation-modal"
			aria-label={t('accommodations.detailsTitle')}
			onClick={(e) => {
				// The dark place around the window, not what is in it
				if (e.target === e.currentTarget) onClose();
			}}
		>
			<div className="accommodation-modal-content">
				<button
					type="button"
					className="accommodation-modal-close"
					aria-label={t('common.close')}
					onClick={onClose}
				>
					<X />
				</button>
				{children}
			</div>
		</dialog>
	);
};

export default AccommodationModal;
