import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WorkOrderStatus } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/** Only the forward-progress statuses reachable via the generic endpoint — assign-technician,
 * confirm and rework each have their own dedicated, more heavily-validated endpoint instead. */
const ALLOWED_TO_STATUSES: WorkOrderStatus[] = [
  WorkOrderStatus.TECHNICIAN_DISPATCHED,
  WorkOrderStatus.CHECKED_IN,
  WorkOrderStatus.IN_PROGRESS,
  WorkOrderStatus.PENDING_MATERIAL,
  WorkOrderStatus.COMPLETED,
  // Resuming after a resident-requested rework re-enters at TECHNICIAN_ASSIGNED.
  WorkOrderStatus.TECHNICIAN_ASSIGNED,
];

export class ChangeWorkOrderStatusDto {
  @ApiProperty({ enum: ALLOWED_TO_STATUSES })
  @IsEnum(WorkOrderStatus)
  @IsIn(ALLOWED_TO_STATUSES)
  toStatus!: WorkOrderStatus;

  /** Required when toStatus is COMPLETED. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  diagnosis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  workPerformed?: string;
}
