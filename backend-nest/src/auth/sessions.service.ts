import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { JwtPayload } from '../common/decorators/current-user.decorator';
import { describeError } from '../common/describe-error';
import { PrismaService } from '../prisma/prisma.service';
import { USER_SELECT, type UserProfile } from '../users/user-profile';
import { SESSION_LIFETIME_MS } from './auth.constants';

const KEY_BYTES = 32;

interface NewSession {
	id: number;
	/** Known only here and in the cookie: the database keeps its hash. */
	key: string;
}

interface FoundSession {
	id: number;
	user: UserProfile;
}

const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex');

/** Sessions in the database: one row for each sign-in. */
@Injectable()
export class SessionsService {
	private readonly logger = new Logger(SessionsService.name);

	constructor(private prisma: PrismaService) {}

	async open(userId: number): Promise<NewSession> {
		await this.deleteExpired();
		const key = randomBytes(KEY_BYTES).toString('base64url');
		const { id } = await this.prisma.session.create({
			data: {
				userId,
				tokenHash: hashOf(key),
				expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
			},
			select: { id: true },
		});
		return { id, key };
	}

	async close(key: string): Promise<void> {
		await this.prisma.session.deleteMany({ where: { tokenHash: hashOf(key) } });
	}

	// Both searches start from the user: the user of a session can be deleted between two queries,
	// and Prisma calls a session without its user an error

	async findByKey(key: string): Promise<FoundSession | undefined> {
		const open = { tokenHash: hashOf(key), expiresAt: { gt: new Date() } };
		const found = await this.prisma.user.findFirst({
			where: { sessions: { some: open } },
			select: { ...USER_SELECT, sessions: { where: open, select: { id: true } } },
		});
		if (!found) return undefined;

		const { sessions, ...user } = found;
		const [session] = sessions;
		return session && { id: session.id, user };
	}

	async findPerson(sessionId: number, userId: number): Promise<JwtPayload | undefined> {
		const user = await this.prisma.user.findFirst({
			where: { id: userId, sessions: { some: { id: sessionId, expiresAt: { gt: new Date() } } } },
			select: { id: true, email: true, role: true },
		});
		return user ? { sub: user.id, email: user.email, role: user.role } : undefined;
	}

	/** Keeps the table small. Nobody should fail to sign in because of it. */
	private async deleteExpired(): Promise<void> {
		try {
			await this.prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
		} catch (error: unknown) {
			this.logger.warn(`Old sessions are not deleted: ${describeError(error)}`);
		}
	}
}
