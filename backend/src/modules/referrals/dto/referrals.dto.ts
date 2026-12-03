import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ReferralStatus, ReferralUrgency } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateReferralDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  visitId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  toDoctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  toDepartment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceId?: string;

  @ApiPropertyOptional({ enum: ReferralUrgency, default: ReferralUrgency.ROUTINE })
  @IsOptional()
  @IsEnum(ReferralUrgency)
  urgency?: ReferralUrgency;

  @ApiProperty({ example: 'EKG va kardiolog maslahati zarur' })
  @IsString()
  @IsNotEmpty()
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateReferralStatusDto {
  @ApiProperty({ enum: ReferralStatus })
  @IsEnum(ReferralStatus)
  status: ReferralStatus;
}

