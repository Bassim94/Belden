import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsArray, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { RequestPriority } from '@prisma/client';

export class CreateRequestDto {
  @ApiProperty({ description: 'The unit the issue is in' })
  @IsUUID()
  unitId!: string;

  @ApiProperty()
  @IsUUID()
  serviceCategoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  serviceSubcategoryId?: string;

  @ApiProperty({ minLength: 3, maxLength: 200 })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  description!: string;

  @ApiPropertyOptional({ enum: RequestPriority, default: RequestPriority.MEDIUM })
  @IsOptional()
  @IsIn(Object.values(RequestPriority))
  priority?: RequestPriority;

  @ApiPropertyOptional({ type: [String], description: 'Free-text visit windows, e.g. "Sat 9-12"' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredVisitWindows?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  accessInstructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @ApiPropertyOptional({
    description: 'Staff-only: create the request on behalf of this resident. Ignored for resident callers.',
  })
  @IsOptional()
  @IsUUID()
  residentUserId?: string;
}
