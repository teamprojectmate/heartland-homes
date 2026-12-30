import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import type { Prisma, Role } from '@prisma/client';
import { notOver } from '../bookings/booking-rules';
import { kyivDay } from '../common/calendar';
import { PaginatedResponse, type PaginationDto, skipOf } from '../common/dto/pagination.dto';
import { DemoService } from '../demo/demo.service';
import { UnpaidBookingsService } from '../payments/unpaid-bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateUserDto } from './dto/update-user.dto';

const USER_SELECT = {
	id: true,
	email: true,
	firstName: true,
	lastName: true,
	role: true,
	isDemo: true,
	createdAt: true,
} as const;

@Injectable()
export class UsersService {
	constructor(
		private prisma: PrismaService,
		private demo: DemoService,
		private unpaid: UnpaidBookingsService,
	) {}

	async findAll(dto: PaginationDto, viewerId: number, viewerRole: Role) {
		const [users, total, mask] = await Promise.all([
			this.prisma.user.findMany({
				select: USER_SELECT,
				skip: skipOf(dto),
				take: dto.size,
				// Without the id, people registered at one moment could be on two pages or on none
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			}),
			this.prisma.user.count(),
			this.demo.emailMask(viewerId, viewerRole),
		]);

		return new PaginatedResponse(users.map(mask), total, dto.page, dto.size);
	}

	async findMe(userId: number) {
		const user = await this.prisma.user.findUnique({
			where: { id: userId },
			select: USER_SELECT,
		});

		if (!user) {
			throw new NotFoundException('User not found');
		}

		return user;
	}

	async updateMe(userId: number, dto: UpdateUserDto) {
		await this.demo.checkOwnProfile(userId);

		return this.prisma.user.update({
			where: { id: userId },
			data: dto,
			select: USER_SELECT,
		});
	}

	async updateRole(userId: number, role: Role, actorId: number) {
		await this.demo.checkManagingUsers(actorId);

		if (userId === actorId) {
			throw new BadRequestException('You cannot change your own role');
		}

		const user = await this.prisma.user.findUnique({
			where: { id: userId },
		});

		if (!user) {
			throw new NotFoundException('User not found');
		}

		this.demo.checkManagedUser(user);

		return this.prisma.user.update({
			where: { id: userId },
			data: { role },
			select: USER_SELECT,
		});
	}

	async remove(userId: number, actorId: number) {
		await this.demo.checkManagingUsers(actorId);

		if (userId === actorId) {
			throw new BadRequestException('You cannot delete your own account here');
		}

		const user = await this.prisma.user.findUnique({
			where: { id: userId },
		});

		if (!user) {
			throw new NotFoundException('User not found');
		}

		this.demo.checkManagedUser(user);
		await this.unpaid.releaseForChange({ OR: [{ userId }, { accommodation: { userId } }] });

		await this.prisma.$transaction(async (tx) => {
			// The locks that a new booking also takes: none can appear between the check and the delete
			await tx.$queryRaw`
				SELECT id FROM accommodations WHERE "userId" = ${userId} ORDER BY id FOR UPDATE`;
			await this.checkNoBookings(tx, userId);
			await tx.user.delete({ where: { id: userId } });
		});
		return { message: 'User deleted' };
	}

	/** Deleting a user also deletes their bookings, their listings and the bookings of other guests there. */
	private async checkNoBookings(tx: Prisma.TransactionClient, userId: number): Promise<void> {
		const paid = await tx.booking.count({
			where: { payment: { isNot: null }, OR: [{ userId }, { accommodation: { userId } }] },
		});
		if (paid > 0) {
			throw new ConflictException('User has bookings with payments');
		}
		const booked = await tx.booking.count({
			where: { accommodation: { userId }, ...notOver(kyivDay(new Date())) },
		});
		if (booked > 0) {
			throw new ConflictException('User has accommodations with bookings that are not over');
		}
	}
}
