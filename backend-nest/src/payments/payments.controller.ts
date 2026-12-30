import {
	Body,
	Controller,
	Get,
	Headers,
	HttpCode,
	HttpStatus,
	Post,
	Query,
	RawBody,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Public } from '../common/decorators/access.decorator';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { MinuteLimit, PER_MINUTE } from '../limits/limits';
import { CheckPaymentDto } from './dto/check-payment.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { SearchPaymentDto } from './dto/search-payment.dto';
import { PaymentsService } from './payments.service';
import { StripeWebhookService } from './stripe-webhook.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
	constructor(
		private paymentsService: PaymentsService,
		private webhook: StripeWebhookService,
	) {}

	@ApiOperation({ summary: 'Open the Stripe page of a booking, or return the one that is open' })
	@ApiResponse({ status: 201, description: 'Payment created successfully' })
	@ApiResponse({ status: 400, description: 'Bad request — invalid input' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@ApiResponse({ status: 403, description: 'Forbidden — not the owner' })
	@ApiResponse({
		status: 409,
		description: 'Conflict — already paid, too late to pay, or the listing is rejected',
	})
	@ApiResponse({ status: 502, description: 'Stripe does not answer' })
	@Post()
	@MinuteLimit(PER_MINUTE.create)
	@ApiBearerAuth()
	create(@Body() dto: CreatePaymentDto, @CurrentUser() user: JwtPayload) {
		return this.paymentsService.create(dto, user.sub);
	}

	@ApiOperation({ summary: 'Ask Stripe about the payment of an own booking' })
	@ApiResponse({ status: 200, description: 'The payment as it is now' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@ApiResponse({ status: 403, description: 'Forbidden — not the owner' })
	@ApiResponse({ status: 404, description: 'No such booking, or it has no payment' })
	@ApiResponse({ status: 502, description: 'Stripe does not answer' })
	@Post('check')
	@MinuteLimit(PER_MINUTE.checkPayment)
	@HttpCode(HttpStatus.OK)
	@ApiBearerAuth()
	check(@Body() dto: CheckPaymentDto, @CurrentUser() user: JwtPayload) {
		return this.paymentsService.check(dto.bookingId, user.sub);
	}

	@ApiOperation({ summary: 'Get payments (own for user, all for manager)' })
	@ApiResponse({ status: 200, description: 'List of payments' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@Get()
	@ApiBearerAuth()
	findPayments(@CurrentUser() user: JwtPayload, @Query() dto: SearchPaymentDto) {
		if (user.role === Role.MANAGER) {
			return this.paymentsService.findAll(dto, user.sub);
		}
		return this.paymentsService.findByUser(user.sub, dto);
	}

	@ApiOperation({ summary: 'Handle Stripe webhook event' })
	@ApiResponse({ status: 200, description: 'Webhook processed successfully' })
	@ApiResponse({ status: 400, description: 'Invalid webhook signature' })
	@ApiResponse({ status: 502, description: 'Not finished: Stripe sends the event again' })
	@ApiResponse({ status: 503, description: 'Stripe is not configured' })
	@Post('webhook')
	@Public()
	@SkipThrottle()
	handleWebhook(@RawBody() payload: Buffer, @Headers('stripe-signature') signature: string) {
		return this.webhook.handle(payload, signature);
	}
}
