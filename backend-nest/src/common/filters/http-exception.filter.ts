import {
	type ArgumentsHost,
	Catch,
	type ExceptionFilter,
	HttpException,
	HttpStatus,
	Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { describeError, placeOf } from '../describe-error';
import { bodyRefusal } from './body-refusal';
import { databaseRefusal } from './database-refusal';

function extractMessage(response: string | object): string | string[] {
	if (typeof response === 'string') {
		return response;
	}

	if ('message' in response) {
		return (response as { message: string | string[] }).message;
	}

	return 'Internal server error';
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
	private readonly logger = new Logger(GlobalExceptionFilter.name);

	catch(exception: unknown, host: ArgumentsHost) {
		const ctx = host.switchToHttp();
		const response = ctx.getResponse<Response>();

		let status = HttpStatus.INTERNAL_SERVER_ERROR;
		let message: string | string[] = 'Internal server error';

		const refusal = databaseRefusal(exception);
		const badBody = bodyRefusal(exception);

		if (exception instanceof HttpException) {
			status = exception.getStatus();
			message = extractMessage(exception.getResponse());
		} else if (badBody) {
			({ status, message } = badBody);
		} else if (refusal) {
			({ status, message } = refusal);
			// The checks of the API let this through, so the log needs the rule that stopped it
			this.logger.warn(`Refused by the database: ${describeError(exception)}`);
		} else {
			this.logger.error(`Unhandled exception: ${describeError(exception)}`, placeOf(exception));
		}

		response.status(status).json({
			statusCode: status,
			message,
			timestamp: new Date().toISOString(),
		});
	}
}
