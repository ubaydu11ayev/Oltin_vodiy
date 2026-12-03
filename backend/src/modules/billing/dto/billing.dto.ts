import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, Min } from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  visitId: string;

  @ApiProperty({ description: 'Takroriy to‘lovni oldini olish uchun unikal kalit' })
  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  @ApiProperty({ example: 175000 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @ApiPropertyOptional({ example: { cash: 100000, card: 75000 } })
  @IsOptional()
  @IsObject()
  splitDetails?: Record<string, number>;

  @ApiPropertyOptional({ description: 'Qo‘shimcha chegirma (UZS)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  additionalDiscount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RefundPaymentDto {
  @ApiProperty({ example: 'Xizmat bekor qilindi' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

