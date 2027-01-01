import type { ReactNode } from 'react';
import '../../styles/components/payment/_payment-checkout.scss';

type PaymentCardProps = {
	title?: string;
	tone?: 'success';
	children: ReactNode;
};

/** The frame of the pages around a payment. */
const PaymentCard = ({ title, tone, children }: PaymentCardProps) => (
	<div className="payment-page">
		<div className="payment-card payment-checkout">
			{title && <h1 className={`payment-title ${tone ?? ''}`.trim()}>{title}</h1>}
			{children}
		</div>
	</div>
);

export default PaymentCard;
