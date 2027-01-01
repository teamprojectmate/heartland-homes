import { type ReactNode, useId } from 'react';

type FormSectionProps = { title: string; children: ReactNode };

const FormSection = ({ title, children }: FormSectionProps) => {
	const id = useId();

	return (
		<section className="account-card listing-section" aria-labelledby={id}>
			<h2 id={id}>{title}</h2>
			{children}
		</section>
	);
};

export default FormSection;
