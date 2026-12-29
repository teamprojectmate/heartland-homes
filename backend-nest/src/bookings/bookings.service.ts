import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import type { Accommodation, Prisma, Role } from '@prisma/client';
import { kyivDay } from '../common/calendar';
import { PaginatedResponse } from '../common/dto/pagination.dto';
import { stayTotal } from '../common/money';
import { DemoService } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateBookingDto } from './dto/create-booking.dto';
import type { SearchBookingDto } from './dto/search-booking.dto';
import type { UpdateBookingDto } from './dto/update-booking.dto';

const BOOKING_INCLUDE = {
	accommodation: true,
	user: { select: { id: true, firstName: true, lastName: true, email: true } },
	payment: true,
} as const;

type BookingWithUser = Prisma.BookingGetPayload<{ include: typeof BOOKING_INCLUDE }>;

@Injectable()
export class BookingsService {
	constructor(
		private prisma: PrismaService,
		private demo: DemoService,
	) {}

	async findAll(dto: SearchBookingDto, viewerId: number, viewerRole: Role) {
		const where: Prisma.BookingWhereInput = {};

		if (dto.userId) {
			where.userId = dto.userId;
		}

		if (dto.status) {
			where.status = dto.status;
		}

		const [items, total] = await Promise.all([
			this.prisma.booking.findMany({
				where,
				skip: dto.skip,
				take: dto.size,
				orderBy: { createdAt: 'desc' },
				include: BOOKING_INCLUDE,
			}),
			this.prisma.booking.count({ where }),
		]);

		const mask = await this.demo.emailMask(viewerId, viewerRole);
		const content = items.map((booking) => ({ ...booking, user: mask(booking.user) }));

		return new PaginatedResponse(content, total, dto.page, dto.size);
	}

	async findMyBookings(userId: number, dto: SearchBookingDto) {
		const where: Prisma.BookingWhereInput = { userId };

		if (dto.status) {
			where.status = dto.status;
		}

		const [items, total] = await Promise.all([
			this.prisma.booking.findMany({
				where,
				skip: dto.skip,
				take: dto.size,
				orderBy: { createdAt: 'desc' },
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
		const booking = await this.findOne(id);

		if (booking.userId !== userId && userRole !== 'MANAGER') {
			throw new ForbiddenException('You can only view your own bookings');
		}

		return this.maskEmail(booking, userId, userRole);
	}

	async create(dto: CreateBookingDto, userId: number) {
		this.validateDates(dto.checkInDate, dto.checkOutDate);

		return this.prisma.$transaction(async (tx) => {
			const { status, dailyRate } = await this.lockAccommodation(tx, dto.accommodationId);
			if (status !== 'PERMITTED') {
				throw new BadRequestException('Accommodation is not available for booking');
			}
			await this.checkOverlap(tx, dto.accommodationId, dto.checkInDate, dto.checkOutDate);

			return tx.booking.create({
				data: {
					accommodationId: dto.accommodationId,
					userId,
					checkInDate: dto.checkInDate,
					checkOutDate: dto.checkOutDate,
					totalPrice: stayTotal(dto.checkInDate, dto.checkOutDate, dailyRate),
				},
				include: BOOKING_INCLUDE,
			});
		});
	}

	async update(id: number, dto: UpdateBookingDto, userId: number, userRole: Role) {
		const booking = await this.findOne(id);
		const isManager = userRole === 'MANAGER';

		if (booking.userId !== userId && !isManager) {
			throw new ForbiddenException('You can only edit your own bookings');
		}

		await this.demo.checkBookingChange(booking, dto, userId, userRole);

		if (dto.accommodationId !== undefined && dto.accommodationId !== booking.accommodationId) {
			throw new BadRequestException('Accommodation of a booking cannot be changed');
		}

		const statusChanged = dto.status !== undefined && dto.status !== booking.status;

		// A customer may only cancel their booking; every other status change is the manager's
		if (statusChanged && !isManager && dto.status !== 'CANCELED') {
			throw new ForbiddenException('Only a manager can change booking status');
		}

		if (statusChanged && !isManager && booking.payment?.status === 'PAID') {
			throw new BadRequestException('A paid booking cannot be canceled online');
		}

		// Resolve final dates: use new values or fall back to existing
		const checkIn = dto.checkInDate ?? booking.checkInDate;
		const checkOut = dto.checkOutDate ?? booking.checkOutDate;
		const datesChanged =
			checkIn.getTime() !== booking.checkInDate.getTime() ||
			checkOut.getTime() !== booking.checkOutDate.getTime();
		const reactivated = statusChanged && booking.status === 'CANCELED';

		const data: Prisma.BookingUncheckedUpdateInput = {};
		if (dto.status !== undefined) {
			data.status = dto.status;
		}

		if (!datesChanged && !reactivated) {
			const updated = await this.prisma.booking.update({
				where: { id },
				data,
				include: BOOKING_INCLUDE,
			});
			return this.maskEmail(updated, userId, userRole);
		}

		if (datesChanged) {
			if (booking.payment?.status === 'PAID') {
				throw new BadRequestException('Cannot modify a paid booking');
			}
			this.validateDates(checkIn, checkOut);
		}

		const updated = await this.prisma.$transaction(async (tx) => {
			const { dailyRate } = await this.lockAccommodation(tx, booking.accommodationId);
			await this.checkOverlap(tx, booking.accommodationId, checkIn, checkOut, id);

			return tx.booking.update({
				where: { id },
				data: {
					...data,
					checkInDate: checkIn,
					checkOutDate: checkOut,
					...(datesChanged && { totalPrice: stayTotal(checkIn, checkOut, dailyRate) }),
				},
				include: BOOKING_INCLUDE,
			});
		});
		return this.maskEmail(updated, userId, userRole);
	}

	async remove(id: number, userId: number, userRole: Role) {
		const booking = await this.findOne(id);

		if (booking.userId !== userId && userRole !== 'MANAGER') {
			throw new ForbiddenException('You can only cancel your own bookings');
		}

		await this.demo.checkBookingDelete(userId, userRole);

		// Deleting cascades to the payment — never wipe the record of money already paid
		if (booking.payment?.status === 'PAID') {
			throw new ConflictException('A paid booking cannot be deleted');
		}

		await this.prisma.booking.delete({ where: { id } });
		return { message: 'Booking deleted' };
	}

	private async maskEmail(booking: BookingWithUser, viewerId: number, viewerRole: Role) {
		const mask = await this.demo.emailMask(viewerId, viewerRole);
		return { ...booking, user: mask(booking.user) };
	}

	/**
	 * Row lock on the accommodation serialises concurrent bookings for the same place,
	 * so two requests cannot both pass the overlap check and insert overlapping dates.
	 * The price is read under the same lock, so the saved total is the price at that moment.
	 */
	private async lockAccommodation(
		tx: Prisma.TransactionClient,
		accommodationId: number,
	): Promise<Pick<Accommodation, 'status' | 'dailyRate'>> {
		const [accommodation] = await tx.$queryRaw<Pick<Accommodation, 'status' | 'dailyRate'>[]>`
			SELECT status, "dailyRate" FROM accommodations WHERE id = ${accommodationId} FOR UPDATE`;
		if (!accommodation) {
			throw new NotFoundException('Accommodation not found');
		}
		return accommodation;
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
			status: { not: 'CANCELED' },
			checkInDate: { lt: checkOut },
			checkOutDate: { gt: checkIn },
		};

		if (excludeBookingId) {
			where.id = { not: excludeBookingId };
		}

		const overlapping = await tx.booking.findFirst({ where });

		if (overlapping) {
			throw new ConflictException('Selected dates are not available');
		}
	}

	private validateDates(checkIn: Date, checkOut: Date): void {
		if (checkOut <= checkIn) {
			throw new BadRequestException('Check-out date must be after check-in date');
		}

		if (checkIn < kyivDay(new Date())) {
			throw new BadRequestException('Check-in date cannot be in the past');
		}
	}
}
