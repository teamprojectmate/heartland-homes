import { ApiProperty } from '@nestjs/swagger';
import { AccommodationStatus, AccommodationType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
	ArrayMaxSize,
	IsArray,
	IsEnum,
	IsInt,
	IsNotEmpty,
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
import { MayBeMissing } from '../../common/may-be-missing.decorator';
import { listFromText, trimString } from '../../common/transforms';

/** Of the whole text. Without it Swagger would take the limit of one name. */
const AMENITIES_TEXT = INPUT_LIMITS.searchAmenities * (INPUT_LIMITS.amenity + 1) - 1;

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

	/** Names with commas between them. The listing has all of them. */
	@ApiProperty({ type: String, maxLength: AMENITIES_TEXT, example: 'WiFi,Parking' })
	@Transform(listFromText)
	@MayBeMissing()
	@IsArray()
	@ArrayMaxSize(INPUT_LIMITS.searchAmenities)
	@IsNotEmpty({ each: true })
	@MaxLength(INPUT_LIMITS.amenity, { each: true })
	amenities?: string[];
}
