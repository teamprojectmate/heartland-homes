import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { INPUT_LIMITS } from '../input-limits';

const DEFAULT_PAGE_SIZE = 10;

export class PaginationDto {
	@ApiPropertyOptional()
	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(0)
	@Max(INPUT_LIMITS.page)
	page: number = 0;

	@ApiPropertyOptional()
	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	@Max(INPUT_LIMITS.pageSize)
	size: number = DEFAULT_PAGE_SIZE;

	@IsOptional()
	@IsString()
	@MaxLength(INPUT_LIMITS.sort)
	sort?: string;
}

/** Not a getter of the class: `?skip=1` in an address would try to write to it. */
export const skipOf = ({ page, size }: PaginationDto): number => page * size;

export class PaginatedResponse<T> {
	content: T[];
	page: number;
	size: number;
	totalElements: number;
	totalPages: number;

	constructor(content: T[], totalElements: number, page: number, size: number) {
		this.content = content;
		this.page = page;
		this.size = size;
		this.totalElements = totalElements;
		this.totalPages = Math.ceil(totalElements / size);
	}
}
