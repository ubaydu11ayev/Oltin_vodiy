import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreatePrescriptionDto } from './dto/prescriptions.dto';

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreatePrescriptionDto, actor: AuthUser) {
    const consultation = await this.prisma.consultation.findUnique({
      where: { id: dto.consultationId },
    });
    if (!consultation) throw new NotFoundException('Konsultatsiya topilmadi');

    const prescription = await this.prisma.prescription.create({
      data: {
        consultationId: consultation.id,
        visitId: consultation.visitId,
        patientId: consultation.patientId,
        doctorId: actor.userId,
        notes: dto.notes,
        items: { create: dto.items },
      },
      include: { items: true, doctor: { select: { id: true, fullName: true, specialization: true } } },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'CREATE_PRESCRIPTION',
      entityType: 'Prescription',
      entityId: prescription.id,
      newValues: { consultationId: consultation.id, itemCount: dto.items.length },
    });

    return prescription;
  }

  findByPatient(patientId: string) {
    return this.prisma.prescription.findMany({
      where: { patientId },
      include: {
        items: true,
        doctor: { select: { id: true, fullName: true, specialization: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

