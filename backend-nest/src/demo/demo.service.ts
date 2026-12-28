import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Accommodation, AccommodationStatus, Booking, Role, User } from '@prisma/client';
import type { UpdateBookingDto } from '../bookings/dto/update-booking.dto';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_MESSAGES } from './demo.constants';

const PRACTICE_LISTING_STATUSES: readonly AccommodationStatus[] = ['PERMITTED', 'REJECTED'];

type Person = Pick<User, 'id' | 'email'>;
type Listing = Pick<Accommodation, 'demoKind'>;

/**
 * Everybody can sign in to the demo accounts, so what they may do is listed here
 * and everything else is refused. Call it after the check of rights: a stranger still gets 403.
 */
@Injectable()
export class DemoService {
	constructor(private prisma: PrismaService) {}

	/** The account behind a demo button: the oldest one, so that everybody gets the same. */
	async findAccount(role: Role): Promise<User> {
		const account = await this.prisma.user.findFirst({
			where: { isDemo: true, role },
			orderBy: { id: 'asc' },
		});
		if (!account) {
			throw new NotFoundException('Demo account not found');
		}
		return account;
	}

	/** Own name of a demo account. */
	async checkOwnProfile(userId: number): Promise<void> {
		if (await this.isDemoUser(userId)) {
			throw new ConflictException(DEMO_MESSAGES.account);
		}
	}

	/** Role or delete, both open to managers only. */
	async checkManagingUsers(actorId: number): Promise<void> {
		if (await this.isDemoUser(actorId)) {
			throw new ConflictException(DEMO_MESSAGES.users);
		}
	}

	checkManagedUser(user: Pick<User, 'isDemo'>): void {
		if (user.isDemo) {
			throw new ConflictException(DEMO_MESSAGES.account);
		}
	}

	/** Any change of a listing except its status, and its delete. */
	async checkListingChange(listing: Listing, actorId: number, actorRole: Role): Promise<void> {
		if (listing.demoKind === 'SEED') {
			throw new ConflictException(DEMO_MESSAGES.seedListing);
		}
		if (listing.demoKind === 'PRACTICE') {
			throw new ConflictException(DEMO_MESSAGES.practiceListing);
		}
		await this.refuseDemoManager(actorId, actorRole, DEMO_MESSAGES.rows);
	}

	async checkListingStatus(
		listing: Listing,
		status: AccommodationStatus,
		actorId: number,
		actorRole: Role,
	): Promise<void> {
		if (listing.demoKind === 'PRACTICE' && PRACTICE_LISTING_STATUSES.includes(status)) {
			return;
		}
		await this.checkListingChange(listing, actorId, actorRole);
	}

	/** `change` is the request as it came: any field next to the status is refused. */
	async checkBookingChange(
		booking: Pick<Booking, 'isPractice'>,
		change: UpdateBookingDto,
		actorId: number,
		actorRole: Role,
	): Promise<void> {
		const { status, ...otherFields } = change;
		const onlyStatus =
			Boolean(status) && Object.values(otherFields).every((value) => value === undefined);

		if (booking.isPractice && onlyStatus) {
			return;
		}
		await this.refuseDemoManager(actorId, actorRole, DEMO_MESSAGES.rows);
	}

	async checkBookingDelete(actorId: number, actorRole: Role): Promise<void> {
		await this.refuseDemoManager(actorId, actorRole, DEMO_MESSAGES.rows);
	}

	async checkPaymentCancel(payerId: number, actorId: number, actorRole: Role): Promise<void> {
		if (payerId !== actorId) {
			await this.refuseDemoManager(actorId, actorRole, DEMO_MESSAGES.payment);
		}
	}

	/**
	 * What to do with a person in an answer to this viewer: everybody can become the demo manager,
	 * so it gets `a***@***` instead of the emails of other people.
	 */
	async emailMask(viewerId: number, viewerRole: Role): Promise<<T extends Person>(person: T) => T> {
		if (!(await this.isDemoManager(viewerId, viewerRole))) {
			return (person) => person;
		}
		return (person) =>
			person.id === viewerId ? person : { ...person, email: `${person.email.charAt(0)}***@***` };
	}

	private async isDemoManager(userId: number, role: Role): Promise<boolean> {
		return role === 'MANAGER' && (await this.isDemoUser(userId));
	}

	private async refuseDemoManager(
		actorId: number,
		actorRole: Role,
		message: string,
	): Promise<void> {
		if (await this.isDemoManager(actorId, actorRole)) {
			throw new ConflictException(message);
		}
	}

	/** Read from the database: tokens issued before the mark existed do not carry it. */
	private async isDemoUser(userId: number): Promise<boolean> {
		const user = await this.prisma.user.findUnique({
			where: { id: userId },
			select: { isDemo: true },
		});
		return user?.isDemo ?? false;
	}
}
