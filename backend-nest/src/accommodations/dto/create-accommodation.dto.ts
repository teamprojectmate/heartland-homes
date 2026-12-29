import { AccommodationType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
	ArrayNotEmpty,
	IsArray,
	IsEnum,
	IsNotEmpty,
	IsNumber,
	IsOptional,
	IsString,
	Matches,
	Max,
	Min,
} from 'class-validator';
import { IsPrice } from '../../common/is-price.decorator';
import { trimString } from '../../common/transforms';

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
/** The forms have the same rule. An empty address removes the picture. */
const HTTPS_OR_EMPTY = /^(https:\/\/[^\s/?#]\S*)?$/i;

export class CreateAccommodationDto {
	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	name!: string;

	@Transform(trimString)
	@IsString()
	@IsOptional()
	nameUk?: string;

	@IsEnum(AccommodationType)
	type!: AccommodationType;

	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	city!: string;

	@Transform(trimString)
	@IsString()
	@IsOptional()
	location?: string;

	@Transform(trimString)
	@IsString()
	@IsOptional()
	locationUk?: string;

	@Transform(({ value }: { value: string }) => (value ? parseFloat(value) : undefined))
	@IsNumber()
	@IsOptional()
	@Min(-MAX_LATITUDE)
	@Max(MAX_LATITUDE)
	latitude?: number;

	@Transform(({ value }: { value: string }) => (value ? parseFloat(value) : undefined))
	@IsNumber()
	@IsOptional()
	@Min(-MAX_LONGITUDE)
	@Max(MAX_LONGITUDE)
	longitude?: number;

	@IsString()
	@IsOptional()
	size?: string;

	@Transform(({ value }: { value: string }) => (value ? parseInt(value, 10) : undefined))
	@IsNumber()
	@IsOptional()
	@Min(1)
	bedrooms?: number;

	@IsPrice()
	dailyRate!: number;

	@IsArray()
	@ArrayNotEmpty()
	@IsString({ each: true })
	amenities!: string[];

	@Transform(trimString)
	@Matches(HTTPS_OR_EMPTY, { message: 'image must be an https address or empty' })
	@IsString()
	@IsOptional()
	image?: string;
}
