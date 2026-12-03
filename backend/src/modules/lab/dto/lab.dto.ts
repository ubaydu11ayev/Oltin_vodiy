import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AbnormalFlag, LabResultStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class LabResultItemDto {
  @ApiProperty({ example: 'Hemoglobin (HGB)' })
  @IsString()
  @IsNotEmpty()
  parameterName: string;

  @ApiProperty({ example: '110' })
  @IsString()
  @IsNotEmpty()
  value: string;

  @ApiPropertyOptional({ example: 'g/L' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  refMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  refMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean;

  @ApiPropertyOptional({ enum: AbnormalFlag })
  @IsOptional()
  @IsEnum(AbnormalFlag)
  abnormalFlag?: AbnormalFlag;
}

export class SaveLabResultDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  visitServiceId: string;

  @ApiPropertyOptional({ enum: LabResultStatus, default: LabResultStatus.COMPLETED })
  @IsOptional()
  @IsEnum(LabResultStatus)
  status?: LabResultStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  summaryNotes?: string;

  @ApiProperty({ type: [LabResultItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LabResultItemDto)
  items: LabResultItemDto[];
}

