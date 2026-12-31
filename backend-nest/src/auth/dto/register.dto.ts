import { Transform } from 'class-transformer';
import { IsByteLength, IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { INPUT_LIMITS } from '../../common/input-limits';
import { normalizeEmail, trimString } from '../../common/transforms';

export class RegisterDto {
	@Transform(normalizeEmail)
	@IsEmail()
	@MaxLength(INPUT_LIMITS.email)
	email!: string;

	@IsString()
	@IsNotEmpty()
	@MinLength(INPUT_LIMITS.passwordMin)
	@IsByteLength(0, INPUT_LIMITS.passwordBytes)
	password!: string;

	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	@MaxLength(INPUT_LIMITS.personName)
	firstName!: string;

	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	@MaxLength(INPUT_LIMITS.personName)
	lastName!: string;
}
