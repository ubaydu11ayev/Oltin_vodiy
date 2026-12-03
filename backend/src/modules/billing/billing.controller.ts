import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { BillingService } from './billing.service';
import { CreatePaymentDto, RefundPaymentDto } from './dto/billing.dto';

@ApiTags('Billing & Cashier')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('visit/:visitId')
  @Roles(Role.SUPER_ADMIN, Role.CASHIER, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Kassa uchun tashrifning umumiy hisoboti' })
  getCheckoutSummary(@Param('visitId') visitId: string) {
    return this.billingService.getCheckoutSummary(visitId);
  }

  @Post('payments')
  @Roles(Role.SUPER_ADMIN, Role.CASHIER)
  @ApiOperation({ summary: 'To‘lov qabul qilish (idempotent tranzaksiya)' })
  createPayment(@Body() dto: CreatePaymentDto, @CurrentUser() actor: AuthUser) {
    return this.billingService.createPayment(dto, actor);
  }

  @Post('payments/:id/refund')
  @Roles(Role.SUPER_ADMIN, Role.CASHIER)
  @ApiOperation({ summary: 'To‘lovni qaytarish (Refund + Audit)' })
  refundPayment(
    @Param('id') id: string,
    @Body() dto: RefundPaymentDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.billingService.refundPayment(id, dto, actor);
  }
}

