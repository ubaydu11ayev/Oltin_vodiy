import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { NotificationStatus, Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications & Telegram')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('telegram-link/:patientId')
  @Roles(Role.SUPER_ADMIN, Role.CASHIER, Role.RECEPTIONIST, Role.LAB_TECH)
  @ApiOperation({ summary: 'Bemor uchun Telegram bog‘lash QR kodi va deep-link yaratish' })
  getTelegramLink(@Param('patientId') patientId: string) {
    return this.notificationsService.generateTelegramLinkQr(patientId);
  }

  @Patch('patient/:patientId/telegram')
  @Roles(Role.SUPER_ADMIN, Role.CASHIER, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Bemorning Telegram raqami yoki chatId sini saqlash' })
  updatePatientTelegram(
    @Param('patientId') patientId: string,
    @Body() body: { telegramPhone?: string; telegramChatId?: string },
  ) {
    return this.notificationsService.updatePatientTelegram(
      patientId,
      body.telegramPhone,
      body.telegramChatId,
    );
  }

  @Post('visit/:visitId/send')
  @Roles(Role.SUPER_ADMIN, Role.CASHIER, Role.RECEPTIONIST, Role.LAB_TECH)
  @ApiOperation({ summary: 'Tashrif hujjatlarini Telegram/SMS orqali navbatga qo‘yish' })
  sendVisitDelivery(@Param('visitId') visitId: string) {
    return this.notificationsService.enqueueVisitDelivery(visitId);
  }

  @Post(':id/resend')
  @Roles(Role.SUPER_ADMIN, Role.CASHIER)
  @ApiOperation({ summary: 'Xabarnomani qayta yuborish' })
  resend(@Param('id') id: string) {
    return this.notificationsService.resend(id);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.CASHIER, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Yuborilgan xabarnomalar holati ro‘yxati' })
  @ApiQuery({ name: 'status', required: false, enum: NotificationStatus })
  findAll(
    @Query('status') status?: NotificationStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.findAll(status, page ? Number(page) : 1, limit ? Number(limit) : 25);
  }
}

