import { AccommodationStatus } from '@prisma/client';
import { IsEnum, IsISO8601 } from 'class-validator';

export class UpdateStatusDto {
	@IsEnum(AccommodationStatus)
	status!: AccommodationStatus;

	/** `updatedAt` of the listing that the manager looked at. */
	@IsISO8601()
	updatedAt!: string;
}
