import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { GuestAllowed } from '../common/decorators/access.decorator';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { IdPipe } from '../common/pipes/id.pipe';
import { HourLimit, MinuteLimit, PER_HOUR, PER_MINUTE } from '../limits/limits';
import { AccommodationsService } from './accommodations.service';
import { CreateAccommodationDto } from './dto/create-accommodation.dto';
import { SearchAccommodationDto } from './dto/search-accommodation.dto';
import { UpdateAccommodationDto } from './dto/update-accommodation.dto';
import { UpdateStatusDto } from './dto/update-status.dto';

@ApiTags('accommodations')
@Controller('accommodations')
export class AccommodationsController {
	constructor(private accommodationsService: AccommodationsService) {}

	@ApiOperation({ summary: 'Search accommodations by filters' })
	@ApiResponse({ status: 200, description: 'Search results returned' })
	@Get('search')
	@GuestAllowed()
	@ApiBearerAuth()
	search(@Query() dto: SearchAccommodationDto, @CurrentUser() viewer?: JwtPayload) {
		return this.accommodationsService.search(dto, viewer);
	}

	@ApiOperation({ summary: 'Get current user accommodations' })
	@ApiResponse({
		status: 200,
		description: 'A page of own accommodations; all of them as a list without `page` and `size`',
	})
	@ApiResponse({ status: 400, description: 'Bad request — invalid page or size' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@Get('me')
	@ApiBearerAuth()
	findMyAccommodations(
		@CurrentUser() user: JwtPayload,
		@Query() dto: PaginationDto,
		@Query() sent: Record<string, unknown>,
	) {
		// The DTO fills in what is missing, and a page opened before the deploy waits for a list
		return 'page' in sent || 'size' in sent
			? this.accommodationsService.findMyPage(user.sub, dto)
			: this.accommodationsService.findMyAccommodations(user.sub);
	}

	@ApiOperation({ summary: 'Get booked dates for an accommodation' })
	@ApiResponse({ status: 200, description: 'List of booked date ranges' })
	@ApiResponse({ status: 404, description: 'Accommodation not found' })
	@Get(':id/booked-dates')
	@GuestAllowed()
	@ApiBearerAuth()
	getBookedDates(@Param('id', IdPipe) id: number, @CurrentUser() viewer?: JwtPayload) {
		return this.accommodationsService.getBookedDates(id, viewer);
	}

	@ApiOperation({ summary: 'Get accommodation by ID' })
	@ApiResponse({ status: 200, description: 'Accommodation found' })
	@ApiResponse({ status: 404, description: 'Accommodation not found' })
	@Get(':id')
	@GuestAllowed()
	@ApiBearerAuth()
	findOne(@Param('id', IdPipe) id: number, @CurrentUser() viewer?: JwtPayload) {
		return this.accommodationsService.findOne(id, viewer);
	}

	@ApiOperation({ summary: 'Get all accommodations with pagination' })
	@ApiResponse({ status: 200, description: 'Paginated list of accommodations' })
	@Get()
	@GuestAllowed()
	@ApiBearerAuth()
	findAll(@Query() dto: PaginationDto, @CurrentUser() viewer?: JwtPayload) {
		const searchDto = Object.assign(new SearchAccommodationDto(), dto);
		return this.accommodationsService.findAll(searchDto, viewer);
	}

	@ApiOperation({ summary: 'Create a new accommodation' })
	@ApiResponse({ status: 201, description: 'Accommodation created successfully' })
	@ApiResponse({ status: 400, description: 'Bad request — invalid input' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@Post()
	@MinuteLimit(PER_MINUTE.create)
	@HourLimit(PER_HOUR.newAccommodation)
	@ApiBearerAuth()
	create(@Body() dto: CreateAccommodationDto, @CurrentUser() user: JwtPayload) {
		return this.accommodationsService.create(dto, user.sub);
	}

	@ApiOperation({ summary: 'Update accommodation by ID' })
	@ApiResponse({ status: 200, description: 'Accommodation updated successfully' })
	@ApiResponse({ status: 400, description: 'Bad request — invalid input' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@ApiResponse({ status: 403, description: 'Forbidden — not the owner' })
	@ApiResponse({ status: 404, description: 'Accommodation not found' })
	@Put(':id')
	@ApiBearerAuth()
	update(
		@Param('id', IdPipe) id: number,
		@Body() dto: UpdateAccommodationDto,
		@CurrentUser() user: JwtPayload,
	) {
		return this.accommodationsService.update(id, dto, user.sub, user.role);
	}

	@ApiOperation({ summary: 'Update accommodation status (manager only)' })
	@ApiResponse({ status: 200, description: 'Status updated successfully' })
	@ApiResponse({ status: 400, description: 'Bad request — invalid status' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@ApiResponse({ status: 403, description: 'Forbidden — manager role required' })
	@ApiResponse({ status: 404, description: 'Accommodation not found' })
	@ApiResponse({
		status: 409,
		description: 'The listing has changed since `updatedAt`, or the demo does not allow it',
	})
	@Patch(':id/status')
	@Roles(Role.MANAGER)
	@ApiBearerAuth()
	updateStatus(
		@Param('id', IdPipe) id: number,
		@Body() dto: UpdateStatusDto,
		@CurrentUser() user: JwtPayload,
	) {
		return this.accommodationsService.updateStatus(id, dto, user.sub, user.role);
	}

	@ApiOperation({ summary: 'Delete accommodation (owner or manager)' })
	@ApiResponse({ status: 200, description: 'Accommodation deleted successfully' })
	@ApiResponse({ status: 401, description: 'Unauthorized' })
	@ApiResponse({ status: 403, description: 'Forbidden — not the owner' })
	@ApiResponse({ status: 404, description: 'Accommodation not found' })
	@ApiResponse({
		status: 409,
		description: 'Accommodation has bookings with payments, or not over',
	})
	@Delete(':id')
	@ApiBearerAuth()
	remove(@Param('id', IdPipe) id: number, @CurrentUser() user: JwtPayload) {
		return this.accommodationsService.remove(id, user.sub, user.role);
	}
}
