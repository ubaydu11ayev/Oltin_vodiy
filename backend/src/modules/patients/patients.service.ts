import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as QRCode from 'qrcode';
import { CryptoService } from '../../common/crypto/crypto.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { CreatePatientDto, UpdatePatientDto } from './dto/patients.dto';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
  ) {}

  normalizePhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.startsWith('998') && digits.length === 12) return `+${digits}`;
    if (digits.length === 9) return `+998${digits}`;
    return phone.trim();
  }

  private async generateCardNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.patient.count();
    const seq = String(count + 1).padStart(5, '0');
    return `OV-${year}-${seq}`;
  }

  async create(dto: CreatePatientDto, actor: AuthUser) {
    const phone = this.normalizePhone(dto.phone);
    const passportHash = dto.passportNumber
      ? this.cryptoService.hmacHash(dto.passportNumber)
      : undefined;

    if (passportHash) {
      const dupPassport = await this.prisma.patient.findUnique({ where: { passportHash } });
      if (dupPassport) {
        throw new ConflictException({
          message: 'Bu pasport raqami bilan bemor allaqachon ro‘yxatga olingan',
          existingPatientId: dupPassport.id,
          cardNumber: dupPassport.cardNumber,
        });
      }
    }

    if (!dto.forceCreate) {
      const dupPhone = await this.prisma.patient.findFirst({
        where: { phone, fullName: { equals: dto.fullName.trim(), mode: 'insensitive' } },
      });
      if (dupPhone) {
        throw new ConflictException({
          message: 'Bu ism va telefon raqamli bemor tizimda mavjud',
          existingPatientId: dupPhone.id,
          cardNumber: dupPhone.cardNumber,
        });
      }
    }

    const cardNumber = await this.generateCardNumber();
    const created = await this.prisma.patient.create({
      data: {
        cardNumber,
        fullName: dto.fullName.trim(),
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
        phone,
        phoneSecondary: dto.phoneSecondary ? this.normalizePhone(dto.phoneSecondary) : undefined,
        address: dto.address,
        passportEncrypted: dto.passportNumber ? this.cryptoService.encrypt(dto.passportNumber) : undefined,
        passportHash,
        bloodType: dto.bloodType,
        allergies: dto.allergies,
        chronicDiseases: dto.chronicDiseases,
        emergencyContactName: dto.emergencyContactName,
        emergencyContactPhone: dto.emergencyContactPhone,
        notes: dto.notes,
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'CREATE_PATIENT',
      entityType: 'Patient',
      entityId: created.id,
      newValues: { cardNumber: created.cardNumber, fullName: created.fullName, phone: created.phone },
    });

    const qrCodeDataUrl = await QRCode.toDataURL(created.cardNumber);
    return { ...this.sanitizePatient(created), qrCodeDataUrl };
  }

  async search(q?: string, page = 1, limit = 20) {
    const take = Math.min(100, Math.max(1, limit));
    const skip = (Math.max(1, page) - 1) * take;
    const where: Prisma.PatientWhereInput = {};

    if (q && q.trim()) {
      const term = q.trim();
      const possiblePassportHash = this.cryptoService.hmacHash(term);
      where.OR = [
        { fullName: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term } },
        { cardNumber: { contains: term, mode: 'insensitive' } },
        { passportHash: possiblePassportHash },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.patient.count({ where }),
    ]);

    return {
      items: items.map((p) => this.sanitizePatient(p)),
      total,
      page,
      limit: take,
    };
  }

  async findOne(id: string, actor: AuthUser) {
    const patient = await this.prisma.patient.findUnique({ where: { id } });
    if (!patient) throw new NotFoundException('Bemor topilmadi');

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'VIEW_PATIENT_RECORD',
      entityType: 'Patient',
      entityId: id,
    });

    const qrCodeDataUrl = await QRCode.toDataURL(patient.cardNumber);
    return { ...this.sanitizePatient(patient), qrCodeDataUrl };
  }

  async update(id: string, dto: UpdatePatientDto, actor: AuthUser) {
    const existing = await this.prisma.patient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Bemor topilmadi');

    const data: Prisma.PatientUpdateInput = {
      fullName: dto.fullName?.trim(),
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      gender: dto.gender,
      phone: dto.phone ? this.normalizePhone(dto.phone) : undefined,
      phoneSecondary: dto.phoneSecondary ? this.normalizePhone(dto.phoneSecondary) : undefined,
      address: dto.address,
      bloodType: dto.bloodType,
      allergies: dto.allergies,
      chronicDiseases: dto.chronicDiseases,
      emergencyContactName: dto.emergencyContactName,
      emergencyContactPhone: dto.emergencyContactPhone,
      notes: dto.notes,
    };

    if (dto.passportNumber) {
      data.passportEncrypted = this.cryptoService.encrypt(dto.passportNumber);
      data.passportHash = this.cryptoService.hmacHash(dto.passportNumber);
    }

    const updated = await this.prisma.patient.update({ where: { id }, data });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'UPDATE_PATIENT',
      entityType: 'Patient',
      entityId: id,
      oldValues: { fullName: existing.fullName, phone: existing.phone },
      newValues: { fullName: updated.fullName, phone: updated.phone },
    });

    return this.sanitizePatient(updated);
  }

  async uploadPhoto(id: string, buffer: Buffer, mimeType: string, actor: AuthUser) {
    const existing = await this.prisma.patient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Bemor topilmadi');

    const ext = mimeType.includes('png') ? 'png' : 'jpg';
    const key = `patients/${id}/photo.${ext}`;
    await this.storageService.uploadBuffer(key, buffer, mimeType);

    await this.prisma.patient.update({ where: { id }, data: { photoFileKey: key } });
    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'UPLOAD_PATIENT_PHOTO',
      entityType: 'Patient',
      entityId: id,
    });

    return { photoFileKey: key };
  }

  private sanitizePatient(patient: any) {
    const { passportEncrypted, passportHash, ...rest } = patient;
    return {
      ...rest,
      hasPassport: Boolean(passportEncrypted),
      telegramLinked: Boolean(patient.telegramChatId),
    };
  }
}

