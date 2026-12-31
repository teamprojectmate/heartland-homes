import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { DemoService } from '../demo/demo.service';
import { DemoRestoreService } from '../demo/demo-restore.service';
import { PrismaService } from '../prisma/prisma.service';
import { USER_SELECT, type UserProfile } from '../users/user-profile';
import { ACCESS_TOKEN_TYPE, type AccessTokenPayload } from './auth.constants';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import { SessionsService } from './sessions.service';

const SALT_ROUNDS = 10;
/** Compared when the email is unknown, so that the time of the answer does not tell it. */
const HASH_OF_NOBODY = '$2b$10$ad5t0tl07fPqImgs0f1wuObGjvk1w1u92wxuGJ0TnGLCRnbVZEpGa';

export interface SignedIn {
	token: string;
	user: UserProfile;
}

export interface NewSignIn extends SignedIn {
	/** For the cookie, never for the body of the answer. */
	sessionKey: string;
}

@Injectable()
export class AuthService {
	constructor(
		private prisma: PrismaService,
		private jwtService: JwtService,
		private sessions: SessionsService,
		private demo: DemoService,
		private demoRestore: DemoRestoreService,
	) {}

	async register(dto: RegisterDto): Promise<UserProfile> {
		const existing = await this.prisma.user.findUnique({
			where: { email: dto.email },
		});

		if (existing) {
			throw new ConflictException('Email already registered');
		}

		const hashedPassword = await bcrypt.hash(dto.password, SALT_ROUNDS);

		return this.prisma.user.create({
			data: {
				email: dto.email,
				password: hashedPassword,
				firstName: dto.firstName,
				lastName: dto.lastName,
			},
			select: USER_SELECT,
		});
	}

	async login(dto: LoginDto, previousKey?: string): Promise<NewSignIn> {
		const found = await this.prisma.user.findUnique({
			where: { email: dto.email },
			select: { ...USER_SELECT, password: true },
		});
		const isPasswordValid = await bcrypt.compare(dto.password, found?.password ?? HASH_OF_NOBODY);

		if (!found || !isPasswordValid) {
			throw new UnauthorizedException('Invalid credentials');
		}

		const { password: _password, ...user } = found;
		return this.signIn(user, previousKey);
	}

	async demoLogin(role: Role, previousKey?: string): Promise<NewSignIn> {
		const account = await this.demo.findAccount(role);
		await this.demoRestore.restoreOncePerDay();
		return this.signIn(account, previousKey);
	}

	/**
	 * The key stays the same: two tabs that reload together, or a repeated request, would otherwise
	 * sign the person out.
	 */
	async refresh(key: string | undefined): Promise<SignedIn> {
		const session = key === undefined ? undefined : await this.sessions.findByKey(key);
		if (!session) {
			throw new UnauthorizedException('The session is over');
		}
		return { token: this.tokenFor(session.user.id, session.id), user: session.user };
	}

	async logout(key: string | undefined): Promise<void> {
		if (key !== undefined) {
			await this.sessions.close(key);
		}
	}

	/** The new cookie takes the place of the previous one, so nobody could end that session later. */
	private async signIn(user: UserProfile, previousKey?: string): Promise<NewSignIn> {
		const { id, key } = await this.sessions.open(user.id);
		// Only now: if the new one cannot be opened, the person keeps the session they had
		if (previousKey !== undefined) {
			await this.sessions.close(previousKey);
		}
		return { token: this.tokenFor(user.id, id), user, sessionKey: key };
	}

	private tokenFor(userId: number, sessionId: number): string {
		const payload: AccessTokenPayload = {
			sub: userId,
			sid: sessionId,
			tokenType: ACCESS_TOKEN_TYPE,
		};
		return this.jwtService.sign(payload);
	}
}
