import { Role } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class DemoLoginDto {
	@IsEnum(Role)
	role!: Role;
}
