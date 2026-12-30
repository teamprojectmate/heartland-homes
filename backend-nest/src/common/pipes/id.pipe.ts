import { type ArgumentMetadata, Injectable, ParseIntPipe } from '@nestjs/common';
import { INPUT_LIMITS } from '../input-limits';

/** `:id` of an address as a number that fits the database. */
@Injectable()
export class IdPipe extends ParseIntPipe {
	override async transform(value: string, metadata: ArgumentMetadata): Promise<number> {
		const id = await super.transform(value, metadata);
		if (id < 1 || id > INPUT_LIMITS.id) {
			throw this.exceptionFactory(`Validation failed (id must be from 1 to ${INPUT_LIMITS.id})`);
		}
		return id;
	}
}
