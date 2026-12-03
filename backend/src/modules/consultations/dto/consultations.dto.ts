import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';

export class SaveConsultationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  visitServiceId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  complaint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  anamnesis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  examination?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  vitals?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'I10' })
  @IsOptional()
  @IsString()
  icd10Code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  icd10Title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  diagnosis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recommendations?: string;
}

