import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { INPUT_LIMITS } from '../../common/input-limits';
import { normalizeEmail } from '../../common/transforms';

export class LoginDto {
	@Transform(normalizeEmail)
	@IsEmail()
	@MaxLength(INPUT_LIMITS.email)
	email!: string;

	@IsString()
	@IsNotEmpty()
	password!: string;
}
