import { type ArgumentMetadata, BadRequestException, ValidationPipe } from '@nestjs/common';

/** Checks what came with the request against its DTO. */
export class BodyPipe extends ValidationPipe {
	async transform(value: unknown, metadata: ArgumentMetadata): Promise<unknown> {
		try {
			return await super.transform(value, metadata);
		} catch (err: unknown) {
			// The checks go into every level of the body, and a thousand levels are too many for the stack
			if (err instanceof RangeError) {
				throw new BadRequestException('Request is nested too deeply');
			}
			throw err;
		}
	}
}
