import { PaymentStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { IsId } from '../../common/is-id.decorator';

export class SearchPaymentDto extends PaginationDto {
	@IsOptional()
	@Type(() => Number)
	@IsId()
	userId?: number;

	@IsEnum(PaymentStatus)
	@IsOptional()
	status?: PaymentStatus;
}
