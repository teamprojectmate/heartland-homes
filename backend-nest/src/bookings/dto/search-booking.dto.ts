import { BookingStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { IsId } from '../../common/is-id.decorator';

export class SearchBookingDto extends PaginationDto {
	@IsOptional()
	@Type(() => Number)
	@IsId()
	userId?: number;

	@IsEnum(BookingStatus)
	@IsOptional()
	status?: BookingStatus;
}
