import { X } from 'lucide-react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import '../../styles/components/accommodation/_accommodation-modal.scss';

type AccommodationModalProps = {
	isOpen: boolean;
	onClose: () => void;
	children: React.ReactNode;
};

const AccommodationModal = React.memo(({ isOpen, onClose, children }: AccommodationModalProps) => {
	const { t } = useTranslation();
	if (!isOpen) return null;

	return (
		<div
			className="accommodation-modal-overlay"
			onClick={onClose}
			onKeyDown={(e) => {
				if (e.key === 'Escape') onClose();
			}}
			role="dialog"
			aria-modal="true"
		>
			<div
				className="accommodation-modal-content"
				onClick={(e) => e.stopPropagation()}
				onKeyDown={(e) => e.stopPropagation()}
				role="document"
			>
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
		</div>
	);
});

AccommodationModal.displayName = 'AccommodationModal';

export default AccommodationModal;
