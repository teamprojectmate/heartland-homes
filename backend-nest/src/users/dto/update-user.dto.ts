import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { INPUT_LIMITS } from '../../common/input-limits';
import { MayBeMissing } from '../../common/may-be-missing.decorator';
import { trimString } from '../../common/transforms';

export class UpdateUserDto {
	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	@MaxLength(INPUT_LIMITS.personName)
	@MayBeMissing()
	firstName?: string;

	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	@MaxLength(INPUT_LIMITS.personName)
	@MayBeMissing()
	lastName?: string;
}
