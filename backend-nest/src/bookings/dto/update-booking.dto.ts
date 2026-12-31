import { BookingStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { IsDay } from '../../common/is-day.decorator';
import { IsId } from '../../common/is-id.decorator';
import { MayBeMissing } from '../../common/may-be-missing.decorator';

export class UpdateBookingDto {
	@IsId()
	@MayBeMissing()
	accommodationId?: number;

	@IsDay()
	@MayBeMissing()
	checkInDate?: Date;

	@IsDay()
	@MayBeMissing()
	checkOutDate?: Date;

	@IsEnum(BookingStatus)
	@MayBeMissing()
	status?: BookingStatus;
}
