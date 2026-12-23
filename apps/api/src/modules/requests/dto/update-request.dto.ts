import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { RequestPriority } from '@prisma/client';

/**
 * Metadata-only edits made during triage/handling. Status changes go through
 * PATCH /requests/:id/status instead — kept separate so the transition engine is the single
 * place that writes RequestStatusHistory and enforces the matrix.
 */
export class UpdateRequestDto {
  @ApiPropertyOptional({ enum: RequestPriority })
  @IsOptional()
  @IsIn(Object.values(RequestPriority))
  priority?: RequestPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  serviceSubcategoryId?: string;

  @ApiPropertyOptional({ description: 'Staff-only, never shown to the resident' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  internalNotes?: string;

  @ApiPropertyOptional({ description: 'Shown to the resident alongside the request' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customerVisibleNotes?: string;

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
}
