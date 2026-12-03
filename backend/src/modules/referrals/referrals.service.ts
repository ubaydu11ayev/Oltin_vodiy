import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ReferralStatus, ReferralUrgency } from '@prisma/client';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { AuditService } from '../audit/audit.service';
import { VisitsService } from '../visits/visits.service';
import { CreateReferralDto, UpdateReferralStatusDto } from './dto/referrals.dto';

@Injectable()
export class ReferralsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visitsService: VisitsService,
    private readonly realtime: RealtimeGateway,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateReferralDto, actor: AuthUser) {
    if (!dto.toDoctorId && !dto.toDepartment) {
      throw new BadRequestException('Qabul qiluvchi shifokor yoki bo‘lim ko‘rsatilishi shart');
    }

    const visit = await this.prisma.visit.findUnique({ where: { id: dto.visitId } });
    if (!visit) throw new NotFoundException('Tashrif topilmadi');

    const referral = await this.prisma.referral.create({
      data: {
        visitId: dto.visitId,
        patientId: visit.patientId,
        fromDoctorId: actor.userId,
        toDoctorId: dto.toDoctorId,
        toDepartment: dto.toDepartment,
        serviceId: dto.serviceId,
        urgency: dto.urgency ?? ReferralUrgency.ROUTINE,
        reason: dto.reason,
        notes: dto.notes,
      },
      include: {
        patient: { select: { id: true, cardNumber: true, fullName: true, phone: true } },
        fromDoctor: { select: { id: true, fullName: true, specialization: true } },
        toDoctor: { select: { id: true, fullName: true, specialization: true } },
        service: true,
      },
    });

    let targetServiceId = dto.serviceId;
    if (!targetServiceId && dto.toDoctorId) {
      const defaultSvc =
        (await this.prisma.service.findFirst({
          where: { defaultDoctorId: dto.toDoctorId, isActive: true },
        })) ||
        (await this.prisma.service.findFirst({
          where: { isLabTest: false, isActive: true },
        }));
      targetServiceId = defaultSvc?.id;
    }

    if (targetServiceId) {
      await this.visitsService.addServices(
        dto.visitId,
        {
          services: [
            {
              serviceId: targetServiceId,
              assignedDoctorId: dto.toDoctorId,
              notes: `Yo‘llanma: ${dto.reason}`,
            },
          ],
        },
        actor,
      );
    }

    this.realtime.emitReferralCreated(dto.toDoctorId, visit.branchId, referral);

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'CREATE_REFERRAL',
      entityType: 'Referral',
      entityId: referral.id,
      newValues: { toDoctorId: dto.toDoctorId, toDepartment: dto.toDepartment, reason: dto.reason },
    });

    return referral;
  }

  getIncoming(actor: AuthUser) {
    return this.prisma.referral.findMany({
      where: {
        OR: [{ toDoctorId: actor.userId }],
      },
      include: {
        patient: {
          select: { id: true, cardNumber: true, fullName: true, phone: true, gender: true, dateOfBirth: true },
        },
        fromDoctor: { select: { id: true, fullName: true, specialization: true, department: true } },
        service: true,
        visit: { select: { id: true, visitNumber: true, visitDate: true, services: true } },
      },
      orderBy: [{ urgency: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async updateStatus(id: string, dto: UpdateReferralStatusDto, actor: AuthUser) {
    const existing = await this.prisma.referral.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Yo‘llanma topilmadi');

    const updated = await this.prisma.referral.update({
      where: { id },
      data: {
        status: dto.status,
        acceptedAt: dto.status === ReferralStatus.ACCEPTED ? new Date() : existing.acceptedAt,
        completedAt: dto.status === ReferralStatus.COMPLETED ? new Date() : existing.completedAt,
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'UPDATE_REFERRAL_STATUS',
      entityType: 'Referral',
      entityId: id,
      oldValues: { status: existing.status },
      newValues: { status: dto.status },
    });

    return updated;
  }
}

