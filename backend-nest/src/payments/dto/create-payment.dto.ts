import { IsOptional, IsString } from 'class-validator';
import { IsId } from '../../common/is-id.decorator';

export class CreatePaymentDto {
	@IsId()
	bookingId!: number;

	@IsString()
	@IsOptional()
	paymentType?: string;
}
