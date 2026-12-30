import { AccommodationStatus, AccommodationType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { INPUT_LIMITS } from '../../common/input-limits';
import { trimString } from '../../common/transforms';

export class SearchAccommodationDto extends PaginationDto {
	@Transform(trimString)
	@IsString()
	@MaxLength(INPUT_LIMITS.city)
	@IsOptional()
	city?: string;

	@IsEnum(AccommodationType)
	@IsOptional()
	type?: AccommodationType;

	@IsOptional()
	@Type(() => Number)
	@IsNumber()
	@Min(0)
	minDailyRate?: number;

	@IsOptional()
	@Type(() => Number)
	@IsNumber()
	@Min(0)
	maxDailyRate?: number;

	@IsEnum(AccommodationStatus)
	@IsOptional()
	status?: AccommodationStatus;
}
