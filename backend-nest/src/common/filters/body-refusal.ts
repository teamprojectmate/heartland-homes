import { HttpStatus } from '@nestjs/common';

interface BodyRefusal {
	status: HttpStatus;
	message: string;
}

/**
 * The answer when a request body cannot be read: too big, an unknown encoding, cut in the middle.
 * The parser marks the errors whose text may be shown to the sender with `expose`.
 */
export function bodyRefusal(err: unknown): BodyRefusal | undefined {
	if (!(err instanceof Error)) {
		return undefined;
	}
	// The checks of emails and passwords throw it for a half of an emoji
	if (err instanceof URIError) {
		return { status: HttpStatus.BAD_REQUEST, message: 'Text is not valid Unicode' };
	}
	const { expose, status } = err as Error & { expose?: unknown; status?: unknown };
	const isRefusal =
		expose === true &&
		typeof status === 'number' &&
		status >= HttpStatus.BAD_REQUEST &&
		status < HttpStatus.INTERNAL_SERVER_ERROR;
	return isRefusal ? { status, message: err.message } : undefined;
}
