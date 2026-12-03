import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, QueueStatus, Role } from '@prisma/client';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { SaveConsultationDto } from './dto/consultations.dto';

@Injectable()
export class ConsultationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async searchIcd10(q?: string) {
    return this.prisma.icd10Code.findMany({
      where: q?.trim()
        ? {
            OR: [
              { code: { contains: q.trim(), mode: 'insensitive' } },
              { title: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : undefined,
      take: 30,
      orderBy: { code: 'asc' },
    });
  }

  async getPatientTimeline(patientId: string, actor: AuthUser) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw new NotFoundException('Bemor topilmadi');

    if (actor.role === Role.DOCTOR) {
      const hasCareRelation = await this.prisma.visitService.findFirst({
        where: { visit: { patientId }, assignedDoctorId: actor.userId },
      });
      const hasReferral = await this.prisma.referral.findFirst({
        where: { patientId, OR: [{ toDoctorId: actor.userId }, { fromDoctorId: actor.userId }] },
      });
      if (!hasCareRelation && !hasReferral) {
        throw new ForbiddenException('Sizda ushbu bemorning tibbiy tarixini ko‘rish huquqi yo‘q');
      }
    }

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'VIEW_PATIENT_RECORD',
      entityType: 'Patient',
      entityId: patientId,
      newValues: { scope: 'FULL_TIMELINE' },
    });

    const visits = await this.prisma.visit.findMany({
      where: { patientId },
      include: {
        services: {
          include: {
            service: true,
            assignedDoctor: { select: { id: true, fullName: true, specialization: true } },
          },
        },
        consultations: {
          include: {
            doctor: { select: { id: true, fullName: true, specialization: true, department: true } },
            prescriptions: { include: { items: true } },
          },
        },
        labResults: {
          include: {
            items: { orderBy: { sortOrder: 'asc' } },
            visitService: { include: { service: true } },
            enteredBy: { select: { id: true, fullName: true } },
          },
        },
        referrals: {
          include: {
            fromDoctor: { select: { id: true, fullName: true, specialization: true } },
            toDoctor: { select: { id: true, fullName: true, specialization: true } },
          },
        },
      },
      orderBy: { visitDate: 'desc' },
    });

    const { passportEncrypted, passportHash, ...safePatient } = patient;
    return { patient: safePatient, visits };
  }

  async saveConsultation(dto: SaveConsultationDto, actor: AuthUser) {
    const vs = await this.prisma.visitService.findUnique({
      where: { id: dto.visitServiceId },
      include: { visit: true },
    });
    if (!vs) throw new NotFoundException('Qabul yozuvi topilmadi');

    const consultation = await this.prisma.consultation.upsert({
      where: { visitServiceId: dto.visitServiceId },
      update: {
        complaint: dto.complaint,
        anamnesis: dto.anamnesis,
        examination: dto.examination,
        vitals: dto.vitals ? (dto.vitals as Prisma.InputJsonValue) : undefined,
        icd10Code: dto.icd10Code,
        icd10Title: dto.icd10Title,
        diagnosis: dto.diagnosis,
        recommendations: dto.recommendations,
      },
      create: {
        visitServiceId: dto.visitServiceId,
        visitId: vs.visitId,
        patientId: vs.visit.patientId,
        doctorId: actor.userId,
        complaint: dto.complaint,
        anamnesis: dto.anamnesis,
        examination: dto.examination,
        vitals: dto.vitals ? (dto.vitals as Prisma.InputJsonValue) : undefined,
        icd10Code: dto.icd10Code,
        icd10Title: dto.icd10Title,
        diagnosis: dto.diagnosis,
        recommendations: dto.recommendations,
      },
      include: { prescriptions: { include: { items: true } } },
    });

    await this.prisma.visitService.update({
      where: { id: vs.id },
      data: { queueStatus: QueueStatus.DONE, completedAt: new Date() },
    });

    this.realtime.emitQueueUpdate({
      branchId: vs.visit.branchId,
      doctorId: vs.assignedDoctorId,
      department: vs.department,
      payload: { type: 'CONSULTATION_SAVED', visitServiceId: vs.id },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'SAVE_CONSULTATION',
      entityType: 'Consultation',
      entityId: consultation.id,
      newValues: { icd10Code: dto.icd10Code, diagnosis: dto.diagnosis },
    });

    return consultation;
  }

  async attachFile(consultationId: string, file: Express.Multer.File, actor: AuthUser) {
    const c = await this.prisma.consultation.findUnique({ where: { id: consultationId } });
    if (!c) throw new NotFoundException('Konsultatsiya topilmadi');

    const key = `consultations/${consultationId}/${Date.now()}-${file.originalname}`;
    await this.storageService.uploadBuffer(key, file.buffer, file.mimetype);

    const existing = Array.isArray(c.attachments) ? (c.attachments as string[]) : [];
    const updated = await this.prisma.consultation.update({
      where: { id: consultationId },
      data: { attachments: [...existing, key] },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'ATTACH_CONSULTATION_FILE',
      entityType: 'Consultation',
      entityId: consultationId,
      newValues: { key },
    });

    return updated;
  }
}

