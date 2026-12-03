import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bot, InputFile, Keyboard } from 'grammy';
import { PdfService } from '../../pdf/pdf.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TelegramBotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramBotService.name);
  private bot: Bot | null = null;
  private botUsername: string | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly pdfService: PdfService,
  ) {}

  getBotUsername(): string {
    return (
      this.botUsername ||
      this.configService.get<string>('TELEGRAM_BOT_USERNAME') ||
      'oltin_vodiy_clinic_bot'
    );
  }

  onModuleInit() {
    const token = this.configService.get<string>('TELEGRAM_BOT_TOKEN');
    if (!token || process.env.NODE_ENV === 'test') {
      this.logger.log('Telegram bot token not configured; bot polling disabled');
      return;
    }

    this.bot = new Bot(token);
    this.bot.api
      .getMe()
      .then((me) => {
        this.botUsername = me.username ?? null;
        this.logger.log(`Telegram bot connected: @${me.username}`);
      })
      .catch((err) => this.logger.warn(`Telegram getMe failed: ${(err as Error).message}`));

    this.bot.command('start', async (ctx) => {
      const startParam = ctx.match?.trim();
      const chatId = String(ctx.chat.id);

      if (startParam) {
        const linkToken = await this.prisma.telegramLinkToken.findUnique({
          where: { token: startParam },
          include: { patient: true },
        });
        if (linkToken && !linkToken.usedAt && linkToken.expiresAt > new Date()) {
          await this.prisma.$transaction([
            this.prisma.patient.update({
              where: { id: linkToken.patientId },
              data: {
                telegramChatId: chatId,
                telegramUsername: ctx.from?.username,
                telegramLinkedAt: new Date(),
              },
            }),
            this.prisma.telegramLinkToken.update({
              where: { id: linkToken.id },
              data: { usedAt: new Date() },
            }),
          ]);
          await ctx.reply(
            `Assalomu alaykum, ${linkToken.patient.fullName}!\nTelegram hisobingiz Oltin Vodiy klinikasi kartangizga (${linkToken.patient.cardNumber}) muvaffaqiyatli ulandi. Hozir so‘nggi tashrif ma’lumotlaringiz yuboriladi...`,
          );
          await this.sendLatestVisitSummary(linkToken.patientId, chatId);
          return;
        }
      }

      const kb = new Keyboard()
        .requestContact('📱 Telefon raqamimni yuborish')
        .resized()
        .oneTime();

      await ctx.reply(
        "Assalomu alaykum! Oltin Vodiy Tibbiyot Markazi botiga xush kelibsiz.\nNatijalar va cheklarni olish uchun iltimos telefon raqamingizni yuboring:",
        { reply_markup: kb },
      );
    });

    this.bot.on('message:contact', async (ctx) => {
      const contact = ctx.message.contact;
      const digits = contact.phone_number.replace(/\D/g, '');
      const normalized = digits.startsWith('998') ? `+${digits}` : `+${digits}`;

      const patient = await this.prisma.patient.findFirst({
        where: {
          OR: [
            { phone: normalized },
            { phone: contact.phone_number },
            { telegramPhone: normalized },
            { telegramPhone: contact.phone_number },
          ],
        },
      });

      if (!patient) {
        await ctx.reply(
          "Kechirasiz, ushbu telefon raqami klinikada ro'yxatdan o'tmagan. Qabulxonaga murojaat qiling.",
        );
        return;
      }

      await this.prisma.patient.update({
        where: { id: patient.id },
        data: {
          telegramChatId: String(ctx.chat.id),
          telegramUsername: ctx.from?.username,
          telegramPhone: normalized,
          telegramLinkedAt: new Date(),
        },
      });

      await ctx.reply(
        `Rahmat, ${patient.fullName}! Karta raqamingiz: ${patient.cardNumber}.\nHisobingiz muvaffaqiyatli ulandi. So‘nggi tashrif ma’lumotlaringiz yuborilmoqda...`,
      );
      await this.sendLatestVisitSummary(patient.id, String(ctx.chat.id));
    });

    this.bot.on('message:text', async (ctx) => {
      const text = ctx.message.text?.trim();
      if (!text || text.startsWith('/')) return;
      const digits = text.replace(/\D/g, '');
      if (digits.length < 9) return;

      const normalized = digits.startsWith('998') && digits.length === 12 ? `+${digits}` : digits.length === 9 ? `+998${digits}` : `+${digits}`;
      const patient = await this.prisma.patient.findFirst({
        where: {
          OR: [{ phone: normalized }, { telegramPhone: normalized }],
        },
      });
      if (!patient) {
        await ctx.reply("Ushbu telefon raqami klinikada topilmadi. Qabulxonaga murojaat qiling.");
        return;
      }

      await this.prisma.patient.update({
        where: { id: patient.id },
        data: {
          telegramChatId: String(ctx.chat.id),
          telegramUsername: ctx.from?.username,
          telegramPhone: normalized,
          telegramLinkedAt: new Date(),
        },
      });
      await ctx.reply(`Rahmat, ${patient.fullName}! Hisobingiz ulandi, ma’lumotlar yuborilmoqda...`);
      await this.sendLatestVisitSummary(patient.id, String(ctx.chat.id));
    });

    this.bot.catch((err) => {
      this.logger.error(`Telegram bot update error: ${err.message}`);
    });

    this.bot
      .start({
        onStart: (botInfo) => {
          this.botUsername = botInfo.username ?? this.botUsername;
          this.logger.log(`Telegram polling active: @${botInfo.username}`);
        },
      })
      .catch((err) => this.logger.error(`Telegram bot polling error: ${(err as Error).message}`));
    this.logger.log('Telegram bot started');
  }

  async onModuleDestroy() {
    if (this.bot) {
      await this.bot.stop();
    }
  }

  async sendLatestVisitSummary(patientId: string, chatId: string): Promise<void> {
    const visits = await this.prisma.visit.findMany({
      where: { patientId },
      include: {
        patient: true,
        services: { include: { service: true } },
        consultations: { include: { doctor: true } },
        prescriptions: { include: { items: true } },
        labResults: true,
      },
      orderBy: { visitDate: 'desc' },
      take: 1,
    });

    const visit = visits[0];
    if (!visit) return;

    const svcLines = (visit.services || []).map(
      (vs: any) => `• ${vs.service?.name || 'Xizmat'}: ${Number(vs.priceAtTime || 0).toLocaleString('uz-UZ')} UZS`,
    );
    const recLines = (visit.consultations || [])
      .filter((c: any) => c.diagnosis || c.recommendations)
      .map(
        (c: any) =>
          `• Tashxis: ${c.icd10Code ? `[${c.icd10Code}] ` : ''}${c.diagnosis || '-'}\n  Tavsiya: ${c.recommendations || '-'}`,
      );
    const rxLines = (visit.prescriptions || []).flatMap((rx: any) =>
      (rx.items || []).map(
        (it: any) => `• ${it.drugName} (${it.dosage}) — ${it.frequency}, ${it.duration}`,
      ),
    );

    const summary = [
      `🏥 Oltin Vodiy Tibbiyot Markazi`,
      `👤 Bemor: ${visit.patient?.fullName || ''} (${visit.patient?.cardNumber || ''})`,
      `📋 Tashrif: ${visit.visitNumber}`,
      svcLines.length ? `\n🩺 Xizmatlar:\n${svcLines.join('\n')}` : '',
      `\n💰 To‘lov ma’lumoti:`,
      `• Jami summa: ${Number(visit.totalAmount).toLocaleString('uz-UZ')} UZS`,
      `• To‘landi: ${Number(visit.paidAmount).toLocaleString('uz-UZ')} UZS`,
      `• Qarz: ${Number(visit.debtAmount).toLocaleString('uz-UZ')} UZS`,
      recLines.length ? `\n📝 Kasallik (Tashxis) va Tavsiyalar:\n${recLines.join('\n')}` : '',
      rxLines.length ? `\n💊 Yozilgan dorilar (Retsept):\n${rxLines.join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const docs: Array<{ buffer: Buffer; filename: string }> = [
      await this.pdfService.generateVisitDocument(visit.id, 'receipt-a4'),
      await this.pdfService.generateVisitDocument(visit.id, 'visit-summary'),
    ];
    if (visit.labResults?.length > 0) {
      docs.push(await this.pdfService.generateVisitDocument(visit.id, 'lab-report'));
    }
    if (visit.prescriptions?.length > 0) {
      docs.push(await this.pdfService.generateVisitDocument(visit.id, 'prescription'));
    }

    await this.sendVisitDocuments(chatId, summary, docs);
  }

  async sendVisitDocuments(
    chatId: string,
    summaryText: string,
    files: Array<{ buffer: Buffer; filename: string }>,
  ): Promise<void> {
    if (!this.bot) {
      throw new Error('Telegram bot is not initialized (missing TELEGRAM_BOT_TOKEN)');
    }
    await this.bot.api.sendMessage(chatId, summaryText, { parse_mode: 'Markdown' }).catch(() =>
      this.bot!.api.sendMessage(chatId, summaryText.replace(/\*/g, '')),
    );
    for (const file of files) {
      await this.bot.api.sendDocument(chatId, new InputFile(file.buffer, file.filename));
    }
  }
}

