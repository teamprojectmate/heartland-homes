import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import type { Accommodation, BookingStatus, Prisma, Role, User } from '@prisma/client';
import { NOT_IN_LISTS } from '../accommodations/listing-fields';
import { kyivDay } from '../common/calendar';
import { PaginatedResponse, skipOf } from '../common/dto/pagination.dto';
import { stayTotal } from '../common/money';
import { DemoService } from '../demo/demo.service';
import { hidePage } from '../payments/hide-page';
import { SettlementService } from '../payments/settlement.service';
import { UnpaidBookingsService } from '../payments/unpaid-bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import {
	BOOKING_MESSAGES,
	MAX_UNPAID,
	paymentAfterCancel,
	refuseDelete,
	refuseNewDates,
	refuseStatus,
	refuseStay,
	shownAs,
	takesNightsOf,
	WAITS_FOR_PAYMENT,
} from './booking-rules';
import type { CreateBookingDto } from './dto/create-booking.dto';
import type { SearchBookingDto } from './dto/search-booking.dto';
import type { UpdateBookingDto } from './dto/update-booking.dto';
import { lockBooking } from './lock-booking';

const BOOKING_INCLUDE = {
	accommodation: { omit: NOT_IN_LISTS },
	user: { select: { id: true, firstName: true, lastName: true, email: true } },
	payment: true,
} as const;

/** The number decides between bookings of the same moment: otherwise one could be on two pages. */
const NEWEST_FIRST: Prisma.BookingOrderByWithRelationInput[] = [
	{ createdAt: 'desc' },
	{ id: 'desc' },
];

type BookingWithUser = Prisma.BookingGetPayload<{ include: typeof BOOKING_INCLUDE }>;
type ListingToBook = Pick<Accommodation, 'status' | 'dailyRate' | 'maxGuests'>;
type EmailMask = Awaited<ReturnType<DemoService['emailMask']>>;

/** Every answer about a booking of another person goes through here. */
const hideFrom = (
	viewerId: number,
	mask: EmailMask,
	booking: BookingWithUser,
): BookingWithUser => ({
	...booking,
	user: mask(booking.user),
	payment: booking.payment && hidePage(booking.payment, booking.userId === viewerId),
});

@Injectable()
export class BookingsService {
	constructor(
		private prisma: PrismaService,
		private demo: DemoService,
		private settlement: SettlementService,
		private unpaid: UnpaidBookingsService,
	) {}

	async findAll(dto: SearchBookingDto, viewerId: number, viewerRole: Role) {
		await this.unpaid.releaseForManager();
		const where: Prisma.BookingWhereInput = {
			...(dto.status && shownAs(dto.status, kyivDay(new Date()))),
			...(dto.userId && { userId: dto.userId }),
		};

		const [items, total] = await Promise.all([
			this.prisma.booking.findMany({
				where,
				skip: skipOf(dto),
				take: dto.size,
				orderBy: NEWEST_FIRST,
				include: BOOKING_INCLUDE,
			}),
			this.prisma.booking.count({ where }),
		]);

		const mask = await this.demo.emailMask(viewerId, viewerRole);
		const content = items.map((booking) => hideFrom(viewerId, mask, booking));

		return new PaginatedResponse(content, total, dto.page, dto.size);
	}

	async findMyBookings(userId: number, dto: SearchBookingDto) {
		await this.unpaid.releaseForRead({ userId });
		const where: Prisma.BookingWhereInput = {
			...(dto.status && shownAs(dto.status, kyivDay(new Date()))),
			userId,
		};

		const [items, total] = await Promise.all([
			this.prisma.booking.findMany({
				where,
				skip: skipOf(dto),
				take: dto.size,
				orderBy: NEWEST_FIRST,
				include: BOOKING_INCLUDE,
			}),
			this.prisma.booking.count({ where }),
		]);

		return new PaginatedResponse(items, total, dto.page, dto.size);
	}

	async findOne(id: number) {
		const booking = await this.prisma.booking.findUnique({
			where: { id },
			include: BOOKING_INCLUDE,
		});

		if (!booking) {
			throw new NotFoundException('Booking not found');
		}

		return booking;
	}

	async findOneForUser(id: number, userId: number, userRole: Role) {
		await this.unpaid.releaseForRead({ id });
		const booking = await this.findOne(id);

		if (booking.userId !== userId && userRole !== 'MANAGER') {
			throw new ForbiddenException('You can only view your own bookings');
		}

		return this.showTo(booking, userId, userRole);
	}

	async create(dto: CreateBookingDto, userId: number) {
		this.checkStay(dto.checkInDate, dto.checkOutDate);
		// Old unpaid bookings of the guest count towards the limit, those of the listing hold the dates
		await this.unpaid.releaseForChange({
			OR: [{ accommodationId: dto.accommodationId }, { userId }],
		});

		return this.prisma.$transaction(async (tx) => {
			const { dailyRate, maxGuests } = await this.lockAccommodation(tx, dto.accommodationId);
			if (dto.guests && maxGuests && dto.guests > maxGuests) {
				throw new BadRequestException(BOOKING_MESSAGES.tooManyGuests);
			}
			await this.checkUnpaid(tx, userId);
			await this.checkOverlap(tx, dto.accommodationId, dto.checkInDate, dto.checkOutDate);

			return tx.booking.create({
				data: {
					accommodationId: dto.accommodationId,
					userId,
					checkInDate: dto.checkInDate,
					checkOutDate: dto.checkOutDate,
					totalPrice: stayTotal(dto.checkInDate, dto.checkOutDate, dailyRate),
					guests: dto.guests,
				},
				include: BOOKING_INCLUDE,
			});
		});
	}

	async update(id: number, dto: UpdateBookingDto, userId: number, userRole: Role) {
		await this.unpaid.releaseForChange({ id });
		const booking = await this.findOne(id);
		const isManager = userRole === 'MANAGER';

		if (booking.userId !== userId && !isManager) {
			throw new ForbiddenException('You can only edit your own bookings');
		}

		await this.demo.checkBookingChange(booking, dto, userId, userRole);

		if (dto.accommodationId !== undefined && dto.accommodationId !== booking.accommodationId) {
			throw new BadRequestException('Accommodation of a booking cannot be changed');
		}

		const newStatus = dto.status === booking.status ? undefined : dto.status;
		const statusChanged = newStatus !== undefined;

		// A customer may only cancel their booking; every other status change is the manager's
		if (statusChanged && !isManager && newStatus !== 'CANCELED') {
			throw new ForbiddenException('Only a manager can change booking status');
		}

		const checkIn = dto.checkInDate ?? booking.checkInDate;
		const checkOut = dto.checkOutDate ?? booking.checkOutDate;
		const datesChanged =
			checkIn.getTime() !== booking.checkInDate.getTime() ||
			checkOut.getTime() !== booking.checkOutDate.getTime();

		if (datesChanged && statusChanged) {
			throw new BadRequestException(BOOKING_MESSAGES.datesAndStatus);
		}

		let updated = booking;
		if (datesChanged) {
			updated = await this.moveDates(booking, dto, isManager);
		} else if (statusChanged) {
			updated = await this.changeStatus(booking, newStatus, isManager);
		}
		// Also when it was canceled before: the same request again finishes what Stripe did not do
		if (dto.status === 'CANCELED') {
			updated = await this.settleCanceled(updated);
		}
		return this.showTo(updated, userId, userRole);
	}

	async remove(id: number, userId: number, userRole: Role) {
		await this.unpaid.releaseForChange({ id });
		const booking = await this.findOne(id);
		const isManager = userRole === 'MANAGER';

		if (booking.userId !== userId && !isManager) {
			throw new ForbiddenException('You can only cancel your own bookings');
		}

		await this.demo.checkBookingDelete(userId, userRole);

		await this.prisma.$transaction(async (tx) => {
			const refusal = refuseDelete(await this.readLocked(tx, id), isManager);
			if (refusal) {
				throw new ConflictException(refusal);
			}
			await tx.booking.delete({ where: { id } });
		});
		return { message: 'Booking deleted' };
	}

	private moveDates(
		{ id, accommodationId }: BookingWithUser,
		dto: UpdateBookingDto,
		isManager: boolean,
	): Promise<BookingWithUser> {
		return this.prisma.$transaction(async (tx) => {
			const { dailyRate } = await this.lockAccommodation(tx, accommodationId);
			const booking = await this.readLocked(tx, id);
			const refusal = refuseNewDates(booking, isManager, kyivDay(new Date()));
			if (refusal) {
				throw new ConflictException(refusal);
			}

			// The day that did not come is the one saved now, not the one read before the lock
			const checkInDate = dto.checkInDate ?? booking.checkInDate;
			const checkOutDate = dto.checkOutDate ?? booking.checkOutDate;
			this.checkStay(checkInDate, checkOutDate);
			await this.checkOverlap(tx, accommodationId, checkInDate, checkOutDate, id);

			const totalPrice = stayTotal(checkInDate, checkOutDate, dailyRate);
			return tx.booking.update({
				where: { id },
				data: { checkInDate, checkOutDate, totalPrice },
				include: BOOKING_INCLUDE,
			});
		});
	}

	private changeStatus(
		{ id, isPractice }: BookingWithUser,
		status: BookingStatus,
		isManager: boolean,
	): Promise<BookingWithUser> {
		return this.prisma.$transaction(async (tx) => {
			const booking = await this.readLocked(tx, id);
			// The daily restore of the demo has just made it an ordinary one, with other rights
			if (booking.isPractice !== isPractice) {
				throw new ConflictException(BOOKING_MESSAGES.status);
			}
			// The same change came twice at once: the second one has nothing to do
			if (booking.status === status) {
				return booking;
			}
			const refusal = refuseStatus(booking, status, isManager, kyivDay(new Date()));
			if (refusal) {
				throw new ConflictException(refusal);
			}
			const { payment } = booking;
			return tx.booking.update({
				where: { id },
				data: {
					status,
					...(status === 'CANCELED' &&
						payment && { payment: { update: { status: paymentAfterCancel(payment) } } }),
				},
				include: BOOKING_INCLUDE,
			});
		});
	}

	private async settleCanceled(booking: BookingWithUser): Promise<BookingWithUser> {
		if (!booking.payment) {
			return booking;
		}
		await this.settlement.finishCancel(booking.id);
		return this.findOne(booking.id);
	}

	private async readLocked(tx: Prisma.TransactionClient, id: number): Promise<BookingWithUser> {
		await lockBooking(tx, id);
		return tx.booking.findUniqueOrThrow({ where: { id }, include: BOOKING_INCLUDE });
	}

	private async showTo(booking: BookingWithUser, viewerId: number, viewerRole: Role) {
		return hideFrom(viewerId, await this.demo.emailMask(viewerId, viewerRole), booking);
	}

	/**
	 * Row lock on the accommodation serialises concurrent bookings for the same place,
	 * so two requests cannot both pass the overlap check and insert overlapping dates.
	 * The rest is read under the same lock: nobody books a listing that has just been rejected
	 * or takes fewer guests now, and the saved total is the price at that moment.
	 */
	private async lockAccommodation(
		tx: Prisma.TransactionClient,
		accommodationId: number,
	): Promise<ListingToBook> {
		const [accommodation] = await tx.$queryRaw<ListingToBook[]>`
			SELECT status, "dailyRate", "maxGuests" FROM accommodations WHERE id = ${accommodationId} FOR UPDATE`;
		if (!accommodation) {
			throw new NotFoundException('Accommodation not found');
		}
		if (accommodation.status !== 'PERMITTED') {
			throw new BadRequestException('Accommodation is not available for booking');
		}
		return accommodation;
	}

	/** The lock on the user makes parallel requests for different listings count one after another. */
	private async checkUnpaid(tx: Prisma.TransactionClient, userId: number): Promise<void> {
		const [user] = await tx.$queryRaw<Pick<User, 'isDemo'>[]>`
			SELECT "isDemo" FROM users WHERE id = ${userId} FOR NO KEY UPDATE`;
		// Everybody books through the same demo accounts
		if (user?.isDemo) {
			return;
		}
		if ((await tx.booking.count({ where: { userId, ...WAITS_FOR_PAYMENT } })) >= MAX_UNPAID) {
			throw new ConflictException(BOOKING_MESSAGES.tooManyUnpaid);
		}
	}

	private async checkOverlap(
		tx: Prisma.TransactionClient,
		accommodationId: number,
		checkIn: Date,
		checkOut: Date,
		excludeBookingId?: number,
	): Promise<void> {
		const where: Prisma.BookingWhereInput = {
			accommodationId,
			...takesNightsOf(checkIn, checkOut),
		};

		if (excludeBookingId) {
			where.id = { not: excludeBookingId };
		}

		const overlapping = await tx.booking.findFirst({ where });

		if (overlapping) {
			throw new ConflictException('Selected dates are not available');
		}
	}

	private checkStay(checkIn: Date, checkOut: Date): void {
		const refusal = refuseStay(checkIn, checkOut, kyivDay(new Date()));
		if (refusal) {
			throw new BadRequestException(refusal);
		}
	}
}
