import { type ReactNode, useId } from 'react';
import { type FieldPath, type RegisterOptions, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { ListingFormData } from '../../utils/listingForm';

export type FieldName = Exclude<FieldPath<ListingFormData>, 'photos' | `amenities${string}`>;

/** What an input needs to work with the form and to say its error and its hint aloud. */
export const useFormField = (
	name: FieldName,
	{ hasHint, ...rules }: { hasHint?: boolean } & RegisterOptions<ListingFormData, FieldName> = {},
) => {
	const { t } = useTranslation();
	const id = useId();
	const { register, getFieldState, formState } = useFormContext<ListingFormData>();
	const { error } = getFieldState(name, formState);
	const errorId = `${id}-error`;
	const hintId = `${id}-hint`;

	return {
		id,
		hintId,
		errorText: error?.message && (
			<span id={errorId} className="form-error">
				{t(error.message)}
			</span>
		),
		input: {
			id,
			...register(name, rules),
			'aria-invalid': Boolean(error),
			'aria-describedby':
				[error && errorId, hasHint && hintId].filter(Boolean).join(' ') || undefined,
		},
	};
};

type FormFieldProps = {
	name: FieldName;
	label: string;
	hint?: ReactNode;
	isRequired?: boolean;
	/** The options of a list */
	children?: ReactNode;
	isLong?: boolean;
	/** The language of what is typed, when it is not the one of the page */
	lang?: string;
	inputMode?: 'decimal' | 'numeric';
	rules?: RegisterOptions<ListingFormData, FieldName>;
};

/** One field of the listing form: a line, a long text or a list. */
const FormField = ({
	name,
	label,
	hint,
	isRequired,
	children,
	isLong,
	lang,
	inputMode,
	rules,
}: FormFieldProps) => {
	const { id, hintId, errorText, input } = useFormField(name, { ...rules, hasHint: Boolean(hint) });
	const field = { ...input, lang, 'aria-required': isRequired };

	return (
		<div className="listing-field">
			<label htmlFor={id} className={isRequired ? 'required' : undefined}>
				{label}
			</label>
			{children ? (
				<select {...field}>{children}</select>
			) : isLong ? (
				<textarea {...field} rows={5} />
			) : (
				<input type="text" inputMode={inputMode} {...field} />
			)}
			{errorText}
			{hint && (
				<span id={hintId} className="listing-hint">
					{hint}
				</span>
			)}
		</div>
	);
};

export default FormField;
