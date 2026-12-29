import { BookingStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsPositive } from 'class-validator';
import { IsDay } from '../../common/is-day.decorator';

export class UpdateBookingDto {
	@IsInt()
	@IsPositive()
	@IsOptional()
	accommodationId?: number;

	@IsDay()
	@IsOptional()
	checkInDate?: Date;

	@IsDay()
	@IsOptional()
	checkOutDate?: Date;

	@IsEnum(BookingStatus)
	@IsOptional()
	status?: BookingStatus;
}
