import { IsInt, IsPositive } from 'class-validator';
import { IsDay } from '../../common/is-day.decorator';

export class CreateBookingDto {
	@IsInt()
	@IsPositive()
	accommodationId!: number;

	@IsDay()
	checkInDate!: Date;

	@IsDay()
	checkOutDate!: Date;
}
