import { plainToInstance } from 'class-transformer';
import {
	IsNotEmpty,
	IsNumber,
	IsOptional,
	IsString,
	Matches,
	MinLength,
	ValidateBy,
	validateSync,
} from 'class-validator';
import { areSiteAddresses } from './site-addresses';

/** A shorter secret of a token can be guessed. */
const JWT_SECRET_MIN = 32;
/** A number without a unit would be read as milliseconds: nobody could stay signed in. */
const TOKEN_LIFETIME = /^[1-9]\d*[smhd]$/;
/** What `openssl rand -hex 32` prints. */
const PROXY_SECRET = /^[0-9a-f]{64}$/;

const AreSiteAddresses = (): PropertyDecorator =>
	ValidateBy({
		name: 'areSiteAddresses',
		validator: {
			validate: areSiteAddresses,
			defaultMessage: () =>
				'$property must be addresses like https://site.com, through a comma, without a slash at the end',
		},
	});

/** A copied space or line break would make both useless. */
const STRIPE_KEY = /^sk_\S+$/;
const WEBHOOK_SECRET = /^whsec_\S+$/;

/** With the first one alone a guest could pay, and the booking would never know about it. */
const areBothStripeKeys = (key?: string, secret?: string): boolean =>
	key || secret ? STRIPE_KEY.test(key ?? '') && WEBHOOK_SECRET.test(secret ?? '') : true;

const AreBothStripeKeys = (): PropertyDecorator =>
	ValidateBy({
		name: 'areBothStripeKeys',
		validator: {
			validate: (_value, args) => {
				const settings = args?.object as EnvironmentVariables;
				return areBothStripeKeys(settings.STRIPE_SECRET_KEY, settings.STRIPE_WEBHOOK_SECRET);
			},
			defaultMessage: () =>
				'STRIPE_SECRET_KEY (sk_...) and STRIPE_WEBHOOK_SECRET (whsec_...) must both be set, or none of them',
		},
	});

export class EnvironmentVariables {
	@IsString()
	@IsNotEmpty()
	DATABASE_URL!: string;

	@IsString()
	@MinLength(JWT_SECRET_MIN)
	JWT_SECRET!: string;

	@Matches(TOKEN_LIFETIME, { message: '$property must be a number with a unit, like 1h or 30m' })
	@IsOptional()
	JWT_EXPIRATION: string = '1h';

	@IsNumber()
	@IsOptional()
	PORT: number = 3000;

	@AreSiteAddresses()
	FRONTEND_URL: string = 'http://localhost:5173';

	@AreBothStripeKeys()
	STRIPE_SECRET_KEY?: string;

	STRIPE_WEBHOOK_SECRET?: string;

	/** The same on the hosting of the site. Without it visitors of the site share one limit. */
	@Matches(PROXY_SECRET, {
		message: '$property must be the 64 characters that `openssl rand -hex 32` prints',
	})
	@IsOptional()
	VISITOR_PROXY_SECRET?: string;

	/** Set by Render itself. */
	@IsString()
	@IsOptional()
	RENDER_GIT_COMMIT?: string;
}

export function validate(config: Record<string, unknown>) {
	const validated = plainToInstance(EnvironmentVariables, config, {
		enableImplicitConversion: true,
	});

	const errors = validateSync(validated, {
		skipMissingProperties: false,
	});

	if (errors.length > 0) {
		// Only the rules: a wrong value may still be a secret
		const rules = errors.flatMap(({ constraints }) => Object.values(constraints ?? {}));
		throw new Error(`Wrong settings:\n- ${rules.join('\n- ')}`);
	}

	return validated;
}
