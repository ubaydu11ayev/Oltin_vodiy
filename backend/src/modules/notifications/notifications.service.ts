import { Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel, NotificationStatus, NotificationType } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import * as crypto from 'crypto';
import * as QRCode from 'qrcode';
import { PdfService } from '../../pdf/pdf.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EskizSmsGateway } from './sms-gateway';
import { TelegramBotService } from './telegram-bot.service';

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly pdfService: PdfService,
    private readonly telegramBot: TelegramBotService,
    private readonly smsGateway: EskizSmsGateway,
  ) {}

  onModuleInit() {
    if (process.env.SKIP_DB_CONNECT === 'true' || process.env.NODE_ENV === 'test') return;

    const connection = {
      host: this.configService.get<string>('REDIS_HOST') || 'localhost',
      port: Number(this.configService.get<string>('REDIS_PORT') || 6379),
      password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
    };

    try {
      this.queue = new Queue('clinic-notifications', { connection });
      this.worker = new Worker(
        'clinic-notifications',
        async (job) => this.processJob(job.data as { notificationId: string }),
        { connection },
      );
      this.worker.on('failed', (job, err) => {
        this.logger.error(`Notification job ${job?.id} failed: ${err.message}`);
      });
    } catch (err) {
      this.logger.warn(`BullMQ init skipped: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }

  async generateTelegramLinkQr(patientId: string) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw new NotFoundException('Bemor topilmadi');

    const token = crypto.randomBytes(16).toString('hex');
    await this.prisma.telegramLinkToken.create({
      data: {
        patientId,
        token,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const botUsername = this.telegramBot.getBotUsername();
    const deepLink = `https://t.me/${botUsername}?start=${token}`;
    const qrCodeDataUrl = await QRCode.toDataURL(deepLink);
    return { deepLink, botUsername, qrCodeDataUrl, expiresInMinutes: 30 };
  }

  async updatePatientTelegram(patientId: string, telegramPhone?: string, telegramChatId?: string) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw new NotFoundException('Bemor topilmadi');

    let normalizedPhone = telegramPhone?.trim();
    if (normalizedPhone) {
      const digits = normalizedPhone.replace(/\D/g, '');
      if (digits.startsWith('998') && digits.length === 12) normalizedPhone = `+${digits}`;
      else if (digits.length === 9) normalizedPhone = `+998${digits}`;
    }

    return this.prisma.patient.update({
      where: { id: patientId },
      data: {
        ...(normalizedPhone ? { telegramPhone: normalizedPhone } : {}),
        ...(telegramChatId ? { telegramChatId: telegramChatId.trim(), telegramLinkedAt: new Date() } : {}),
      },
    });
  }

  async enqueueVisitDelivery(visitId: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: { patient: true },
    });
    if (!visit) throw new NotFoundException('Tashrif topilmadi');

    const channels: Array<{ channel: NotificationChannel; recipient: string }> = [
      {
        channel: NotificationChannel.SMS,
        recipient: visit.patient.telegramPhone || visit.patient.phone,
      },
    ];
    if (visit.patient.telegramChatId) {
      channels.push({
        channel: NotificationChannel.TELEGRAM,
        recipient: visit.patient.telegramChatId,
      });
    }

    let primaryLog: any = null;
    for (const item of channels) {
      const log = await this.prisma.notificationLog.create({
        data: {
          patientId: visit.patientId,
          visitId: visit.id,
          channel: item.channel,
          type: NotificationType.VISIT_SUMMARY,
          recipient: item.recipient,
          status: NotificationStatus.QUEUED,
        },
      });

      if (this.queue) {
        const job = await this.queue.add(
          'visit-delivery',
          { notificationId: log.id },
          { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
        );
        await this.prisma.notificationLog.update({
          where: { id: log.id },
          data: { jobId: String(job.id) },
        });
      } else {
        await this.processJob({ notificationId: log.id });
      }
      primaryLog = await this.prisma.notificationLog.findUnique({ where: { id: log.id } });
    }

    return primaryLog;
  }

  async processJob(data: { notificationId: string }) {
    const log = await this.prisma.notificationLog.findUnique({
      where: { id: data.notificationId },
      include: {
        patient: true,
        visit: {
          include: {
            services: { include: { service: true } },
            labResults: true,
            prescriptions: { include: { items: true } },
            consultations: { include: { doctor: true } },
          },
        },
      },
    });
    if (!log || !log.visit) return;

    try {
      if (log.channel === NotificationChannel.TELEGRAM && log.patient.telegramChatId) {
        const docs: Array<{ buffer: Buffer; filename: string }> = [];
        docs.push(await this.pdfService.generateVisitDocument(log.visit.id, 'receipt-a4'));
        docs.push(await this.pdfService.generateVisitDocument(log.visit.id, 'visit-summary'));
        if (log.visit.labResults.length > 0) {
          docs.push(await this.pdfService.generateVisitDocument(log.visit.id, 'lab-report'));
        }
        if (log.visit.prescriptions.length > 0) {
          docs.push(await this.pdfService.generateVisitDocument(log.visit.id, 'prescription'));
        }

        const svcLines = (log.visit.services || []).map(
          (vs: any) =>
            `• ${vs.service?.name || 'Xizmat'}: ${Number(vs.priceAtTime || 0).toLocaleString('uz-UZ')} UZS`,
        );
        const rxLines = (log.visit.prescriptions || []).flatMap((rx: any) =>
          (rx.items || []).map(
            (it: any) => `• ${it.drugName} (${it.dosage}) — ${it.frequency}, ${it.duration}`,
          ),
        );
        const recLines = (log.visit.consultations || [])
          .filter((c: any) => c.diagnosis || c.recommendations)
          .map(
            (c: any) =>
              `• Tashxis: ${c.icd10Code ? `[${c.icd10Code}] ` : ''}${c.diagnosis || '-'}\n  Tavsiya: ${c.recommendations || '-'}`,
          );

        const summary = [
          `🏥 *Oltin Vodiy Tibbiyot Markazi*`,
          `👤 Bemor: ${log.patient.fullName} (${log.patient.cardNumber})`,
          `📋 Tashrif: ${log.visit.visitNumber}`,
          svcLines.length ? `\n🩺 *Xizmatlar:*\n${svcLines.join('\n')}` : '',
          `\n💰 *To‘lov ma’lumoti:*`,
          `• Jami summa: ${Number(log.visit.totalAmount).toLocaleString('uz-UZ')} UZS`,
          `• Chegirma: ${Number(log.visit.discountAmount).toLocaleString('uz-UZ')} UZS`,
          `• To‘landi: ${Number(log.visit.paidAmount).toLocaleString('uz-UZ')} UZS`,
          `• Qarz: ${Number(log.visit.debtAmount).toLocaleString('uz-UZ')} UZS`,
          recLines.length ? `\n📝 *Kasallik (Tashxis) va Tavsiyalar:*\n${recLines.join('\n')}` : '',
          rxLines.length ? `\n💊 *Yozilgan dorilar (Retsept):*\n${rxLines.join('\n')}` : '',
          `\n📎 Barcha PDF hujjatlar ilova qilindi. Sog‘ bo‘ling!`,
        ]
          .filter(Boolean)
          .join('\n');

        await this.telegramBot.sendVisitDocuments(log.patient.telegramChatId, summary, docs);
      } else {
        const diag = (log.visit.consultations || [])
          .map((c: any) => c.diagnosis)
          .filter(Boolean)
          .join(', ');
        const drugs = (log.visit.prescriptions || [])
          .flatMap((rx: any) => (rx.items || []).map((it: any) => `${it.drugName} ${it.dosage}`))
          .join(', ');
        const smsText = [
          `Oltin Vodiy klinikasi: ${log.patient.fullName} (${log.visit.visitNumber}).`,
          `Jami: ${Number(log.visit.totalAmount).toLocaleString('uz-UZ')} UZS, To'landi: ${Number(log.visit.paidAmount).toLocaleString('uz-UZ')} UZS.`,
          diag ? `Tashxis: ${diag}.` : '',
          drugs ? `Dorilar: ${drugs}.` : '',
        ]
          .filter(Boolean)
          .join(' ');
        await this.smsGateway.sendSms(log.patient.telegramPhone || log.patient.phone, smsText);
      }

      await this.prisma.notificationLog.update({
        where: { id: log.id },
        data: {
          status: NotificationStatus.SENT,
          attempts: { increment: 1 },
          sentAt: new Date(),
          lastError: null,
        },
      });
    } catch (err) {
      await this.prisma.notificationLog.update({
        where: { id: log.id },
        data: {
          status: NotificationStatus.FAILED,
          attempts: { increment: 1 },
          lastError: (err as Error).message,
        },
      });
      throw err;
    }
  }

  async resend(notificationId: string) {
    const log = await this.prisma.notificationLog.findUnique({ where: { id: notificationId } });
    if (!log) throw new NotFoundException('Xabarnoma topilmadi');

    await this.prisma.notificationLog.update({
      where: { id: notificationId },
      data: { status: NotificationStatus.QUEUED, lastError: null },
    });

    if (this.queue) {
      await this.queue.add(
        'visit-delivery',
        { notificationId },
        { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
      );
    }
    return { queued: true, id: notificationId };
  }

  async findAll(status?: NotificationStatus, page = 1, limit = 25) {
    const take = Math.min(100, Math.max(1, limit));
    const skip = (Math.max(1, page) - 1) * take;
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
      this.prisma.notificationLog.findMany({
        where,
        include: {
          patient: { select: { id: true, fullName: true, phone: true, cardNumber: true } },
          visit: { select: { id: true, visitNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.notificationLog.count({ where }),
    ]);
    return { items, total, page, limit: take };
  }
}

