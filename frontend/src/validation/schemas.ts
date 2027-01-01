import { z } from 'zod';
import { bytesOf, INPUT_LIMITS, lengthOf } from './limits';

// Otherwise zod tries to build code from text, and the content policy of the site reports it
z.config({ jitless: true });

// Validation messages use i18n keys — translated via t() in form components
const V = {
	emailRequired: 'validation.emailRequired',
	emailInvalid: 'validation.emailInvalid',
	passwordMin: 'validation.passwordMin',
	firstNameMin: 'validation.firstNameMin',
	lastNameMin: 'validation.lastNameMin',
	confirmPassword: 'validation.confirmPassword',
	passwordsNoMatch: 'validation.passwordsNoMatch',
	checkInRequired: 'validation.checkInRequired',
	checkOutRequired: 'validation.checkOutRequired',
	checkOutAfterCheckIn: 'validation.checkOutAfterCheckIn',
	firstNameRequired: 'validation.firstNameRequired',
	lastNameRequired: 'validation.lastNameRequired',
	emailMax: 'validation.emailMax',
	passwordNewMin: 'validation.passwordNewMin',
	passwordBytes: 'validation.passwordBytes',
	personNameMax: 'validation.personNameMax',
} as const;

const upTo = (limit: number) => (text: string) => lengthOf(text.trim()) <= limit;

const email = z
	.string()
	.min(1, V.emailRequired)
	.email(V.emailInvalid)
	.refine(upTo(INPUT_LIMITS.email), V.emailMax);

// ── Login ──
export const loginSchema = z.object({
	email,
	password: z.string().min(6, V.passwordMin),
});

export type LoginFormData = z.infer<typeof loginSchema>;

// ── Register ──
export const registerSchema = z
	.object({
		firstName: z
			.string()
			.trim()
			.min(2, V.firstNameMin)
			.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
		lastName: z
			.string()
			.trim()
			.min(2, V.lastNameMin)
			.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
		email,
		password: z
			.string()
			.refine((text) => lengthOf(text) >= INPUT_LIMITS.passwordMin, V.passwordNewMin)
			.refine((text) => bytesOf(text) <= INPUT_LIMITS.passwordBytes, V.passwordBytes),
		confirmPassword: z.string().min(1, V.confirmPassword),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: V.passwordsNoMatch,
		path: ['confirmPassword'],
	});

export type RegisterFormData = z.infer<typeof registerSchema>;

// ── Booking ──
export const bookingSchema = z
	.object({
		checkInDate: z.string().min(1, V.checkInRequired),
		checkOutDate: z.string().min(1, V.checkOutRequired),
		// Chosen from a list, so a wrong number cannot be entered
		guests: z.number(),
	})
	.refine((data) => new Date(data.checkOutDate) > new Date(data.checkInDate), {
		message: V.checkOutAfterCheckIn,
		path: ['checkOutDate'],
	});

export type BookingFormData = z.infer<typeof bookingSchema>;

// ── Profile ──
export const profileSchema = z.object({
	email: z.string().min(1, V.emailRequired).email(V.emailInvalid),
	firstName: z
		.string()
		.trim()
		.min(1, V.firstNameRequired)
		.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
	lastName: z
		.string()
		.trim()
		.min(1, V.lastNameRequired)
		.refine(upTo(INPUT_LIMITS.personName), V.personNameMax),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
