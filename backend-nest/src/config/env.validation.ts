import { plainToInstance } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString, validateSync } from 'class-validator';

export class EnvironmentVariables {
	@IsString()
	@IsNotEmpty()
	DATABASE_URL!: string;

	@IsString()
	@IsNotEmpty()
	JWT_SECRET!: string;

	@IsString()
	@IsOptional()
	JWT_EXPIRATION: string = '1h';

	@IsNumber()
	@IsOptional()
	PORT: number = 3000;

	@IsString()
	@IsOptional()
	FRONTEND_URL: string = 'http://localhost:5173';

	@IsString()
	@IsOptional()
	STRIPE_SECRET_KEY?: string;

	@IsString()
	@IsOptional()
	STRIPE_WEBHOOK_SECRET?: string;

	/** The same on the hosting of the site. Without it visitors of the site share one limit. */
	@IsString()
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
		throw new Error(errors.toString());
	}

	return validated;
}
