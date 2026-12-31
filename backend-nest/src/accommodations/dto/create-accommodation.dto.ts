import { AccommodationType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
	ArrayMaxSize,
	ArrayNotEmpty,
	ArrayUnique,
	IsArray,
	IsEnum,
	IsInt,
	IsNotEmpty,
	IsNumber,
	IsOptional,
	IsString,
	Matches,
	Max,
	MaxLength,
	Min,
} from 'class-validator';
import { INPUT_LIMITS } from '../../common/input-limits';
import { IsPrice } from '../../common/is-price.decorator';
import { MayBeMissing } from '../../common/may-be-missing.decorator';
import { formNumber, trimString, trimStrings } from '../../common/transforms';

/** The forms have the same rule. An empty address removes the picture. */
const HTTPS_OR_EMPTY = /^(https:\/\/[^\s/?#]\S*)?$/i;
const HTTPS = /^https:\/\/[^\s/?#]\S*$/i;

export class CreateAccommodationDto {
	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	@MaxLength(INPUT_LIMITS.listingName)
	name!: string;

	@Transform(trimString)
	@IsString()
	@IsOptional()
	@MaxLength(INPUT_LIMITS.listingName)
	nameUk?: string | null;

	@IsEnum(AccommodationType)
	type!: AccommodationType;

	@Transform(trimString)
	@IsString()
	@IsNotEmpty()
	@MaxLength(INPUT_LIMITS.city)
	city!: string;

	@Transform(trimString)
	@IsString()
	@IsOptional()
	@MaxLength(INPUT_LIMITS.address)
	location?: string | null;

	@Transform(trimString)
	@IsString()
	@IsOptional()
	@MaxLength(INPUT_LIMITS.address)
	locationUk?: string | null;

	@Transform(formNumber)
	@IsNumber()
	@IsOptional()
	@Min(INPUT_LIMITS.latitudeMin)
	@Max(INPUT_LIMITS.latitude)
	latitude?: number | null;

	@Transform(formNumber)
	@IsNumber()
	@IsOptional()
	@Min(INPUT_LIMITS.longitudeMin)
	@Max(INPUT_LIMITS.longitude)
	longitude?: number | null;

	@IsString()
	@IsOptional()
	@MaxLength(INPUT_LIMITS.area)
	size?: string | null;

	@Transform(formNumber)
	@IsInt()
	@IsOptional()
	@Min(1)
	@Max(INPUT_LIMITS.bedrooms)
	bedrooms?: number | null;

	@Transform(formNumber)
	@IsInt()
	@IsOptional()
	@Min(1)
	@Max(INPUT_LIMITS.guests)
	maxGuests?: number | null;

	@IsPrice()
	dailyRate!: number;

	@Transform(trimStrings)
	@IsArray()
	@ArrayNotEmpty()
	@ArrayMaxSize(INPUT_LIMITS.amenities)
	@IsString({ each: true })
	@IsNotEmpty({ each: true })
	@MaxLength(INPUT_LIMITS.amenity, { each: true })
	amenities!: string[];

	@Transform(trimString)
	@Matches(HTTPS_OR_EMPTY, { message: 'image must be an https address or empty' })
	@IsString()
	@IsOptional()
	@MaxLength(INPUT_LIMITS.image)
	image?: string | null;

	/** Shown after `image`, which stays the cover. */
	@Transform(trimStrings)
	@MayBeMissing()
	@IsArray()
	@ArrayMaxSize(INPUT_LIMITS.morePhotos)
	@ArrayUnique()
	@Matches(HTTPS, { each: true, message: 'each of images must be an https address' })
	@MaxLength(INPUT_LIMITS.image, { each: true })
	images?: string[];

	/** Plain text, never HTML. */
	@Transform(trimString)
	@IsString()
	@IsOptional()
	@MaxLength(INPUT_LIMITS.description)
	description?: string | null;

	@Transform(trimString)
	@IsString()
	@IsOptional()
	@MaxLength(INPUT_LIMITS.description)
	descriptionUk?: string | null;
}
