import { applyDecorators } from '@nestjs/common';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsDate } from 'class-validator';
import { parseDay } from './calendar';

/** What is not a day stays as it came, and `IsDate` refuses it. */
const toDay = ({ value }: TransformFnParams): unknown =>
	typeof value === 'string' ? (parseDay(value) ?? value) : value;

/** Accepts only a real calendar day, `YYYY-MM-DD`. */
export const IsDay = (): PropertyDecorator =>
	applyDecorators(
		Transform(toDay),
		IsDate({ message: '$property must be a real day in the format YYYY-MM-DD' }),
	);
