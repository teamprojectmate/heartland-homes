import { AccommodationStatus } from '@prisma/client';
import { IsEnum, IsISO8601 } from 'class-validator';
import { MayBeMissing } from '../../common/may-be-missing.decorator';

export class UpdateStatusDto {
	@IsEnum(AccommodationStatus)
	status!: AccommodationStatus;

	/** `updatedAt` of the listing that the manager looked at. Without it nothing is compared. */
	@MayBeMissing()
	@IsISO8601()
	updatedAt?: string;
}
