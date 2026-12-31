import { AccommodationStatus, AccommodationType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
	IsEnum,
	IsInt,
	IsNumber,
	IsOptional,
	IsString,
	Max,
	MaxLength,
	Min,
	ValidateIf,
} from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { INPUT_LIMITS } from '../../common/input-limits';
import { IsDay } from '../../common/is-day.decorator';
import { trimString } from '../../common/transforms';

/** One day alone is not a stay: with either of them both are checked. */
const hasDay = ({ checkIn, checkOut }: SearchAccommodationDto): boolean =>
	checkIn !== undefined || checkOut !== undefined;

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

	@IsDay()
	@ValidateIf(hasDay)
	checkIn?: Date;

	@IsDay()
	@ValidateIf(hasDay)
	checkOut?: Date;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(INPUT_LIMITS.guests)
	guests?: number;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(INPUT_LIMITS.bedrooms)
	bedrooms?: number;
}
