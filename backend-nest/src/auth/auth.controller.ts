import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../common/decorators/access.decorator';
import { MinuteLimit, PER_MINUTE } from '../limits/limits';
import type { UserProfile } from '../users/user-profile';
import { AuthService, type NewSignIn, type SignedIn } from './auth.service';
import { DemoLoginDto } from './dto/demo-login.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { SessionCookie } from './session-cookie';

@ApiTags('auth')
@Controller('auth')
@Public()
@ApiResponse({ status: 415, description: 'The body is not JSON' })
export class AuthController {
	constructor(
		private authService: AuthService,
		private cookie: SessionCookie,
	) {}

	@ApiOperation({ summary: 'Register a new user. It does not sign in' })
	@ApiResponse({ status: 201, description: 'User registered successfully' })
	@ApiResponse({ status: 400, description: 'Bad request — invalid input' })
	@ApiResponse({ status: 409, description: 'User with this email already exists' })
	@Post('registration')
	@MinuteLimit(PER_MINUTE.signIn)
	register(@Body() dto: RegisterDto): Promise<UserProfile> {
		return this.authService.register(dto);
	}

	@ApiOperation({ summary: 'Log in with email and password' })
	@ApiResponse({ status: 200, description: 'Login successful, the session is in the cookie' })
	@ApiResponse({ status: 400, description: 'Bad request — invalid input' })
	@ApiResponse({ status: 401, description: 'Invalid credentials' })
	@Post('login')
	@MinuteLimit(PER_MINUTE.signIn)
	@HttpCode(HttpStatus.OK)
	async login(
		@Body() dto: LoginDto,
		@Req() request: Request,
		@Res({ passthrough: true }) response: Response,
	): Promise<SignedIn> {
		return this.answer(response, await this.authService.login(dto, this.cookie.read(request)));
	}

	@ApiOperation({ summary: 'Log in to a public demo account, without a password' })
	@ApiResponse({ status: 200, description: 'Login successful, the session is in the cookie' })
	@ApiResponse({ status: 400, description: 'Bad request — unknown role' })
	@ApiResponse({ status: 404, description: 'Demo account not found' })
	@Post('demo')
	@MinuteLimit(PER_MINUTE.signIn)
	@HttpCode(HttpStatus.OK)
	async demoLogin(
		@Body() { role }: DemoLoginDto,
		@Req() request: Request,
		@Res({ passthrough: true }) response: Response,
	): Promise<SignedIn> {
		return this.answer(response, await this.authService.demoLogin(role, this.cookie.read(request)));
	}

	@ApiOperation({ summary: 'Get a new access token for the session of the cookie' })
	@ApiResponse({ status: 200, description: 'A new token and the user' })
	@ApiResponse({ status: 401, description: 'No session, or it is over' })
	@Post('refresh')
	@MinuteLimit(PER_MINUTE.refresh)
	@HttpCode(HttpStatus.OK)
	refresh(@Req() request: Request): Promise<SignedIn> {
		return this.authService.refresh(this.cookie.read(request));
	}

	@ApiOperation({ summary: 'End the session of the cookie' })
	@ApiResponse({ status: 200, description: 'Logged out, also when there was no session' })
	@Post('logout')
	@HttpCode(HttpStatus.OK)
	async logout(
		@Req() request: Request,
		@Res({ passthrough: true }) response: Response,
	): Promise<void> {
		await this.authService.logout(this.cookie.read(request));
		this.cookie.clear(response);
	}

	private answer(response: Response, { sessionKey, ...signedIn }: NewSignIn): SignedIn {
		this.cookie.set(response, sessionKey);
		return signedIn;
	}
}
