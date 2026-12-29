import { IsInt, IsPositive } from 'class-validator';

export class CheckPaymentDto {
	@IsInt()
	@IsPositive()
	bookingId!: number;
}
