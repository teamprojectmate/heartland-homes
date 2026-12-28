import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import type { Role } from '@prisma/client';
import { DemoService } from '../demo/demo.service';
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
	) {}

	async findAll(viewerId: number, viewerRole: Role) {
		const users = await this.prisma.user.findMany({
			select: USER_SELECT,
			orderBy: { createdAt: 'desc' },
		});
		const mask = await this.demo.emailMask(viewerId, viewerRole);

		return users.map((user) => mask(user));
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

		// Deleting cascades to the user's own bookings and to every booking on accommodations they own,
		// with their payments — never wipe records of money already paid
		const paidBookings = await this.prisma.booking.count({
			where: {
				payment: { status: 'PAID' },
				OR: [{ userId }, { accommodation: { userId } }],
			},
		});

		if (paidBookings > 0) {
			throw new ConflictException('User has paid bookings and cannot be deleted');
		}

		await this.prisma.user.delete({ where: { id: userId } });
		return { message: 'User deleted' };
	}
}
