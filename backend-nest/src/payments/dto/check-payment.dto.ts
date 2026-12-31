import { IsId } from '../../common/is-id.decorator';

export class CheckPaymentDto {
	@IsId()
	bookingId!: number;
}
