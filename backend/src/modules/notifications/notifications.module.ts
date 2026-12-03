import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { EskizSmsGateway } from './sms-gateway';
import { TelegramBotService } from './telegram-bot.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, TelegramBotService, EskizSmsGateway],
  exports: [NotificationsService],
})
export class NotificationsModule {}

