import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import type { Accommodation, Prisma, Role } from '@prisma/client';
import { notOver, refuseStay } from '../bookings/booking-rules';
import { kyivDay, nightsBetween } from '../common/calendar';
import type { JwtPayload } from '../common/decorators/current-user.decorator';
import { PaginatedResponse, type PaginationDto, skipOf } from '../common/dto/pagination.dto';
import { stayTotal } from '../common/money';
import { DemoService } from '../demo/demo.service';
import { UnpaidBookingsService } from '../payments/unpaid-bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateAccommodationDto } from './dto/create-accommodation.dto';
import type { SearchAccommodationDto } from './dto/search-accommodation.dto';
import type { UpdateAccommodationDto } from './dto/update-accommodation.dto';
import type { UpdateStatusDto } from './dto/update-status.dto';
import { NOT_IN_LISTS } from './listing-fields';
import { listingFilters } from './listing-filters';
import { LISTING_CHANGED } from './listing-messages';

const ACCOMMODATION_INCLUDE = {
	user: { select: { id: true, firstName: true, lastName: true } },
} as const;

const ALLOWED_SORT_FIELDS = ['name', 'city', 'dailyRate', 'createdAt', 'type'] as const;
type ListingOrder = Prisma.AccommodationOrderByWithRelationInput;
/** Without it equal rows have no fixed order, and one of them could be on two pages or on none. */
const TIE_BREAKER: ListingOrder = { id: 'desc' };
const DEFAULT_ORDER: ListingOrder[] = [{ createdAt: 'desc' }, TIE_BREAKER];

/** Only approved listings are public; the owner and a manager also see the others. */
const visibleTo = (viewer?: JwtPayload): Prisma.AccommodationWhereInput => {
	if (viewer?.role === 'MANAGER') {
		return {};
	}
	return viewer
		? { OR: [{ status: 'PERMITTED' }, { userId: viewer.sub }] }
		: { status: 'PERMITTED' };
};

/** What the same dates would cost in a booking, so that the page does not count money itself. */
const stayOf = (
	{ dailyRate }: Pick<Accommodation, 'dailyRate'>,
	checkIn: Date,
	checkOut: Date,
) => ({
	nights: nightsBetween(checkIn, checkOut),
	total: stayTotal(checkIn, checkOut, dailyRate),
});

@Injectable()
export class AccommodationsService {
	constructor(
		private prisma: PrismaService,
		private demo: DemoService,
		private unpaid: UnpaidBookingsService,
	) {}

	async search(dto: SearchAccommodationDto, viewer?: JwtPayload) {
		const { checkIn, checkOut } = dto;
		if (checkIn && checkOut) {
			const refusal = refuseStay(checkIn, checkOut, kyivDay(new Date()));
			if (refusal) {
				throw new BadRequestException(refusal);
			}
			await this.unpaid.releaseForSearch(checkIn, checkOut);
		}

		const where: Prisma.AccommodationWhereInput = {
			AND: [visibleTo(viewer), listingFilters(dto)],
		};
		const orderBy = this.parseSort(dto.sort);

		const [items, total] = await Promise.all([
			this.prisma.accommodation.findMany({
				where,
				skip: skipOf(dto),
				take: dto.size,
				orderBy,
				omit: NOT_IN_LISTS,
				include: ACCOMMODATION_INCLUDE,
			}),
			this.prisma.accommodation.count({ where }),
		]);

		const content =
			checkIn && checkOut
				? items.map((item) => ({ ...item, stay: stayOf(item, checkIn, checkOut) }))
				: items;
		return new PaginatedResponse(content, total, dto.page, dto.size);
	}

	async findAll(dto: SearchAccommodationDto, viewer?: JwtPayload) {
		const where = visibleTo(viewer);
		const [items, total] = await Promise.all([
			this.prisma.accommodation.findMany({
				where,
				skip: skipOf(dto),
				take: dto.size,
				orderBy: DEFAULT_ORDER,
				omit: NOT_IN_LISTS,
				include: ACCOMMODATION_INCLUDE,
			}),
			this.prisma.accommodation.count({ where }),
		]);

		return new PaginatedResponse(items, total, dto.page, dto.size);
	}

	async findMyAccommodations(userId: number) {
		return this.prisma.accommodation.findMany({
			where: { userId },
			orderBy: DEFAULT_ORDER,
			omit: NOT_IN_LISTS,
		});
	}

	async findMyPage(userId: number, dto: PaginationDto) {
		const where = { userId };
		const [items, total] = await Promise.all([
			this.prisma.accommodation.findMany({
				where,
				skip: skipOf(dto),
				take: dto.size,
				orderBy: DEFAULT_ORDER,
				omit: NOT_IN_LISTS,
			}),
			this.prisma.accommodation.count({ where }),
		]);

		return new PaginatedResponse(items, total, dto.page, dto.size);
	}

	findOne(id: number, viewer?: JwtPayload) {
		return this.findExisting(id, visibleTo(viewer));
	}

	private async findExisting(id: number, visible: Prisma.AccommodationWhereInput = {}) {
		const accommodation = await this.prisma.accommodation.findUnique({
			where: { ...visible, id },
			include: ACCOMMODATION_INCLUDE,
		});

		if (!accommodation) {
			throw new NotFoundException('Accommodation not found');
		}

		return accommodation;
	}

	async create(dto: CreateAccommodationDto, userId: number) {
		return this.prisma.accommodation.create({
			data: {
				...dto,
				userId,
			},
		});
	}

	async update(id: number, dto: UpdateAccommodationDto, userId: number, userRole: Role) {
		const accommodation = await this.findExisting(id);

		const isManager = userRole === 'MANAGER';

		if (accommodation.userId !== userId && !isManager) {
			throw new ForbiddenException('You can only edit your own accommodations');
		}

		await this.demo.checkListingChange(accommodation, userId, userRole);

		// An owner's edit goes back to moderation, so an approved listing cannot be changed unchecked
		const data: Prisma.AccommodationUpdateInput = isManager
			? dto
			: { ...dto, status: 'REQUIRES_VERIFICATION' };

		return this.prisma.accommodation.update({ where: { id }, data });
	}

	async updateStatus(
		id: number,
		{ status, updatedAt }: UpdateStatusDto,
		userId: number,
		userRole: Role,
	) {
		const accommodation = await this.findExisting(id);
		await this.demo.checkListingStatus(accommodation, status, userId, userRole);

		return this.prisma.$transaction(async (tx) => {
			// An edit of the owner waits for this lock, so nothing unseen can be approved
			await tx.$queryRaw`SELECT id FROM accommodations WHERE id = ${id} FOR UPDATE`;
			const saved = await tx.accommodation.findUnique({
				where: { id },
				select: { updatedAt: true, demoKind: true },
			});
			if (!saved) {
				throw new NotFoundException('Accommodation not found');
			}

			const isOtherVersion = new Date(updatedAt).getTime() !== saved.updatedAt.getTime();
			// The rules of the demo were checked before the lock, for the old kind
			if (isOtherVersion || saved.demoKind !== accommodation.demoKind) {
				throw new ConflictException(LISTING_CHANGED);
			}
			return tx.accommodation.update({ where: { id }, data: { status } });
		});
	}

	async getBookedDates(accommodationId: number, viewer?: JwtPayload) {
		await this.findOne(accommodationId, viewer);
		await this.unpaid.releaseForRead({ accommodationId });

		return this.prisma.booking.findMany({
			where: {
				accommodationId,
				status: { not: 'CANCELED' },
				checkOutDate: { gt: kyivDay(new Date()) },
			},
			select: { checkInDate: true, checkOutDate: true },
			orderBy: { checkInDate: 'asc' },
		});
	}

	async remove(id: number, userId: number, userRole: Role) {
		const accommodation = await this.findExisting(id);

		if (accommodation.userId !== userId && userRole !== 'MANAGER') {
			throw new ForbiddenException('You can only delete your own accommodations');
		}

		await this.demo.checkListingChange(accommodation, userId, userRole);
		await this.unpaid.releaseForChange({ accommodationId: id });

		await this.prisma.$transaction(async (tx) => {
			// The lock that a new booking also takes: none can appear between the check and the delete
			await tx.$queryRaw`SELECT id FROM accommodations WHERE id = ${id} FOR UPDATE`;
			await this.checkNoBookings(tx, id);
			await tx.accommodation.delete({ where: { id } });
		});
		return { message: 'Accommodation deleted' };
	}

	/** Deleting a listing also deletes its bookings, so all must be over or canceled, without payments. */
	private async checkNoBookings(
		tx: Prisma.TransactionClient,
		accommodationId: number,
	): Promise<void> {
		if (await tx.booking.count({ where: { accommodationId, payment: { isNot: null } } })) {
			throw new ConflictException('Accommodation has bookings with payments');
		}
		if (await tx.booking.count({ where: { accommodationId, ...notOver(kyivDay(new Date())) } })) {
			throw new ConflictException('Accommodation has bookings that are not over');
		}
	}

	private parseSort(sort?: string): ListingOrder[] {
		if (!sort) {
			return DEFAULT_ORDER;
		}

		const [field, direction] = sort.split(',');

		if (!field) {
			return DEFAULT_ORDER;
		}

		const order = direction?.toLowerCase() === 'asc' ? 'asc' : 'desc';

		if (ALLOWED_SORT_FIELDS.includes(field as (typeof ALLOWED_SORT_FIELDS)[number])) {
			return [{ [field]: order }, TIE_BREAKER];
		}

		return DEFAULT_ORDER;
	}
}
