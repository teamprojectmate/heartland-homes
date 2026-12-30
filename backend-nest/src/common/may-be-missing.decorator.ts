import { ValidateIf } from 'class-validator';

/** Unlike `IsOptional`, it does not let `null` through: the column always needs a value. */
export const MayBeMissing = (): PropertyDecorator =>
	ValidateIf((_dto, value: unknown) => value !== undefined);
