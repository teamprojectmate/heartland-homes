import {
	Body,
	Controller,
	Get,
	Headers,
	HttpCode,
	HttpStatus,
	ParseIntPipe,
	Post,
	Query,
	RawBody,
	UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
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
	@ApiResponse({
		status: 409,
		description: 'Conflict — already paid, the stay is over, or the listing is rejected',
	})
	@ApiResponse({ status: 502, description: 'Stripe does not answer' })
	@Post()
	@UseGuards(JwtAuthGuard)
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
	@HttpCode(HttpStatus.OK)
	@UseGuards(JwtAuthGuard)
	@ApiBearerAuth()
	check(@Body() dto: CheckPaymentDto, @CurrentUser() user: JwtPayload) {
		return this.paymentsService.check(dto.bookingId, user.sub);
	}

	@ApiOperation({ summary: 'Get payments (own for user, all for manager)' })
	@ApiResponse({ status: 200, description: 'List of payments' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@Get()
	@UseGuards(JwtAuthGuard)
	@ApiBearerAuth()
	findPayments(@CurrentUser() user: JwtPayload, @Query() dto: SearchPaymentDto) {
		if (user.role === Role.MANAGER) {
			return this.paymentsService.findAll(dto);
		}
		return this.paymentsService.findByUser(user.sub, dto);
	}

	@ApiOperation({ summary: 'Cancel a payment' })
	@ApiResponse({ status: 200, description: 'Payment cancelled successfully' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@ApiResponse({ status: 403, description: 'Forbidden — not the owner' })
	@ApiResponse({ status: 404, description: 'Payment not found' })
	@Get('cancel')
	@UseGuards(JwtAuthGuard)
	@ApiBearerAuth()
	cancel(@Query('id', ParseIntPipe) id: number, @CurrentUser() user: JwtPayload) {
		return this.paymentsService.cancel(id, user.sub, user.role);
	}

	@ApiOperation({ summary: 'Handle Stripe webhook event' })
	@ApiResponse({ status: 200, description: 'Webhook processed successfully' })
	@ApiResponse({ status: 400, description: 'Invalid webhook signature' })
	@ApiResponse({ status: 502, description: 'Not finished: Stripe sends the event again' })
	@ApiResponse({ status: 503, description: 'Stripe is not configured' })
	@Post('webhook')
	handleWebhook(@RawBody() payload: Buffer, @Headers('stripe-signature') signature: string) {
		return this.webhook.handle(payload, signature);
	}
}
