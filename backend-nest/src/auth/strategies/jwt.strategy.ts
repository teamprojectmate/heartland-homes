import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ACCESS_TOKEN_TYPE, type AccessTokenPayload } from '../auth.constants';
import { SessionsService } from '../sessions.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
	constructor(
		configService: ConfigService,
		private sessions: SessionsService,
	) {
		super({
			jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
			ignoreExpiration: false,
			secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
			algorithms: ['HS256'],
		});
	}

	/** The token only names the person: the role and the right to be here come from the database. */
	async validate({ sub, sid, tokenType }: Partial<AccessTokenPayload>): Promise<JwtPayload> {
		if (tokenType !== ACCESS_TOKEN_TYPE || typeof sub !== 'number' || typeof sid !== 'number') {
			throw new UnauthorizedException();
		}
		const person = await this.sessions.findPerson(sid, sub);
		if (!person) {
			throw new UnauthorizedException();
		}
		return person;
	}
}
