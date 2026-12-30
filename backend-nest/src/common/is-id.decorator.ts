import { applyDecorators } from '@nestjs/common';
import { IsInt, IsPositive, Max } from 'class-validator';
import { INPUT_LIMITS } from './input-limits';

/** A number that fits the column of an id: a bigger one would end as an error of the database. */
export const IsId = (): PropertyDecorator =>
	applyDecorators(IsInt(), IsPositive(), Max(INPUT_LIMITS.id));
