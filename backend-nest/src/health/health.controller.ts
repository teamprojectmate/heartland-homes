import { Controller, Get, Header } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/decorators/access.decorator';

interface HealthResponse {
	status: 'ok';
	commit: string | null;
}

@ApiTags('Health')
@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
	constructor(private readonly configService: ConfigService) {}

	// Does not ask the database: Render calls this all the time and would keep the database awake
	@Get()
	@Header('Cache-Control', 'no-store')
	@ApiOperation({ summary: 'Tell that the server runs, and which commit' })
	getHealth(): HealthResponse {
		return { status: 'ok', commit: this.configService.get<string>('RENDER_GIT_COMMIT') ?? null };
	}
}
