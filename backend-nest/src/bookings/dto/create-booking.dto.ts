import { IsDay } from '../../common/is-day.decorator';
import { IsId } from '../../common/is-id.decorator';

export class CreateBookingDto {
	@IsId()
	accommodationId!: number;

	@IsDay()
	checkInDate!: Date;

	@IsDay()
	checkOutDate!: Date;
}
