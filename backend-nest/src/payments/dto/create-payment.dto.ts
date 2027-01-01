import { IsId } from '../../common/is-id.decorator';

export class CreatePaymentDto {
	@IsId()
	bookingId!: number;
}
