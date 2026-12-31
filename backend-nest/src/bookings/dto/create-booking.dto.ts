import { IsInt, Max, Min } from 'class-validator';
import { INPUT_LIMITS } from '../../common/input-limits';
import { IsDay } from '../../common/is-day.decorator';
import { IsId } from '../../common/is-id.decorator';
import { MayBeMissing } from '../../common/may-be-missing.decorator';

export class CreateBookingDto {
	@IsId()
	accommodationId!: number;

	@IsDay()
	checkInDate!: Date;

	@IsDay()
	checkOutDate!: Date;

	/** A page that was opened before this field appeared does not send it. */
	@IsInt()
	@Min(1)
	@Max(INPUT_LIMITS.guests)
	@MayBeMissing()
	guests?: number;
}
