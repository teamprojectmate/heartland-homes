import { PartialType } from '@nestjs/swagger';
import { CreateAccommodationDto } from './create-accommodation.dto';

/** A field may be missing, but `null` clears only a field that the database lets be empty. */
export class UpdateAccommodationDto extends PartialType(CreateAccommodationDto, {
	skipNullProperties: false,
}) {}
