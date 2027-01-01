import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useListKeys } from './useListKeys';

type Option = { value: string; label: string; icon?: LucideIcon };

type OptionSelectProps = {
	id: string;
	label: string;
	/** Shown when nothing is chosen, and the first item of the list. */
	anyLabel: string;
	value: string;
	options: Option[];
	onChange: (value: string) => void;
	look: keyof typeof LOOKS;
};

const LOOKS = {
	search: {
		field: 'search-input-group',
		trigger: 'custom-select-trigger',
		dropdown: 'custom-select-dropdown',
		chevronSize: 14,
	},
	filter: {
		field: 'filter-field',
		trigger: 'filter-select-trigger',
		dropdown: 'filter-dropdown',
		chevronSize: 12,
	},
};

const Chevron = ({ open, size }: { open: boolean; size: number }) => (
	<svg
		className={`chevron ${open ? 'open' : ''}`}
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2.5"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
	>
		<path d="m6 9 6 6 6-6" />
	</svg>
);

const OptionLabel = ({ icon: Icon, label }: { icon?: LucideIcon; label: string }) => (
	<>
		{Icon && <Icon className="type-icon" />} {label}
	</>
);

const OptionSelect = (props: OptionSelectProps) => {
	const { id, label, anyLabel, value, options, onChange } = props;
	const look = LOOKS[props.look];
	const [open, setOpen] = useState(false);
	const fieldRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const items: Option[] = [{ value: '', label: anyLabel }, ...options];
	const selected = options.find((option) => option.value === value);

	useEffect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (!fieldRef.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener('mousedown', handleClickOutside);
		return () => document.removeEventListener('mousedown', handleClickOutside);
	}, []);

	const close = () => {
		buttonRef.current?.focus();
		setOpen(false);
	};
	const choose = (next: string) => {
		onChange(next);
		close();
	};
	const handleKeyDown = useListKeys({
		isOpen: open,
		listRef,
		close,
		choose: (index) => choose(items[index].value),
	});

	return (
		<div className={look.field} ref={fieldRef}>
			<label htmlFor={id}>{label}</label>
			<button
				ref={buttonRef}
				type="button"
				id={id}
				className={look.trigger}
				onClick={() => setOpen((wasOpen) => !wasOpen)}
				aria-haspopup="listbox"
				aria-expanded={open}
			>
				<span className={selected ? 'selected-value' : 'placeholder-value'}>
					{selected ? <OptionLabel icon={selected.icon} label={selected.label} /> : anyLabel}
				</span>
				<Chevron open={open} size={look.chevronSize} />
			</button>
			{open && (
				<div
					ref={listRef}
					className={look.dropdown}
					role="listbox"
					aria-label={label}
					tabIndex={-1}
					onKeyDown={handleKeyDown}
				>
					{items.map((option) => (
						// biome-ignore lint/a11y/useKeyWithClickEvents: the list above listens to the keyboard
						<div
							key={option.value}
							role="option"
							tabIndex={-1}
							aria-selected={value === option.value}
							className={`dropdown-item ${value === option.value ? 'active' : ''}`}
							onClick={() => choose(option.value)}
						>
							<OptionLabel icon={option.icon} label={option.label} />
						</div>
					))}
				</div>
			)}
		</div>
	);
};

export default OptionSelect;
