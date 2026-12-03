import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SmsGateway {
  sendSms(phone: string, message: string): Promise<{ success: boolean; messageId?: string }>;
}

@Injectable()
export class EskizSmsGateway implements SmsGateway {
  private readonly logger = new Logger(EskizSmsGateway.name);
  private tokenCache: { token: string; expiresAt: number } | null = null;

  constructor(private readonly configService: ConfigService) {}

  async sendSms(phone: string, message: string): Promise<{ success: boolean; messageId?: string }> {
    const provider = this.configService.get<string>('SMS_PROVIDER') || 'mock';
    if (provider === 'mock') {
      this.logger.log(`[MOCK SMS] To: ${phone} | Message: ${message}`);
      return { success: true, messageId: `mock-${Date.now()}` };
    }

    const baseUrl = this.configService.get<string>('ESKIZ_BASE_URL') || 'https://notify.eskiz.uz/api';
    const token = await this.getToken(baseUrl);
    const cleanPhone = phone.replace(/\D/g, '');

    const res = await fetch(`${baseUrl}/message/sms/send`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mobile_phone: cleanPhone,
        message,
        from: this.configService.get<string>('ESKIZ_FROM') || '4546',
      }),
    });

    if (!res.ok) {
      throw new Error(`Eskiz SMS error: ${res.status} ${await res.text()}`);
    }
    const data: any = await res.json();
    return { success: true, messageId: data?.id };
  }

  private async getToken(baseUrl: string): Promise<string> {
    if (this.tokenCache && this.tokenCache.expiresAt > Date.now()) {
      return this.tokenCache.token;
    }
    const email = this.configService.get<string>('ESKIZ_EMAIL') || '';
    const password = this.configService.get<string>('ESKIZ_PASSWORD') || '';
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error('Eskiz auth failed');
    const data: any = await res.json();
    this.tokenCache = {
      token: data.data.token,
      expiresAt: Date.now() + 25 * 24 * 60 * 60 * 1000,
    };
    return this.tokenCache.token;
  }
}

