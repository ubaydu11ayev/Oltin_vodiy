import { Injectable, NotFoundException } from '@nestjs/common';
import { AbnormalFlag, LabResultStatus, QueueStatus } from '@prisma/client';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { SaveLabResultDto } from './dto/lab.dto';

@Injectable()
export class LabService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly realtime: RealtimeGateway,
    private readonly auditService: AuditService,
  ) {}

  getQueue(branchId: string) {
    return this.prisma.visitService.findMany({
      where: {
        visit: { branchId },
        service: { isLabTest: true },
        queueStatus: { in: [QueueStatus.WAITING, QueueStatus.IN_PROGRESS, QueueStatus.DONE] },
      },
      include: {
        service: { include: { labParameters: { orderBy: { sortOrder: 'asc' } } } },
        visit: {
          include: {
            patient: {
              select: { id: true, cardNumber: true, fullName: true, gender: true, dateOfBirth: true },
            },
          },
        },
        labResult: { include: { items: { orderBy: { sortOrder: 'asc' } } } },
      },
      orderBy: [{ queueStatus: 'asc' }, { queueNumber: 'asc' }],
      take: 100,
    });
  }

  evaluateAbnormal(item: { value: string; refMin?: number; refMax?: number; abnormalFlag?: AbnormalFlag; isAbnormal?: boolean }) {
    if (item.abnormalFlag && item.abnormalFlag !== AbnormalFlag.NORMAL) {
      return { isAbnormal: true, abnormalFlag: item.abnormalFlag };
    }
    const numericVal = Number(item.value.replace(',', '.'));
    if (!Number.isNaN(numericVal)) {
      if (item.refMin !== undefined && item.refMin !== null && numericVal < item.refMin) {
        return { isAbnormal: true, abnormalFlag: AbnormalFlag.LOW };
      }
      if (item.refMax !== undefined && item.refMax !== null && numericVal > item.refMax) {
        return { isAbnormal: true, abnormalFlag: AbnormalFlag.HIGH };
      }
    }
    return {
      isAbnormal: item.isAbnormal ?? false,
      abnormalFlag: item.abnormalFlag ?? AbnormalFlag.NORMAL,
    };
  }

  async saveResult(dto: SaveLabResultDto, actor: AuthUser) {
    const vs = await this.prisma.visitService.findUnique({
      where: { id: dto.visitServiceId },
      include: { visit: true, service: true },
    });
    if (!vs) throw new NotFoundException('Tahlil buyurtmasi topilmadi');

    const status = dto.status ?? LabResultStatus.COMPLETED;
    const preparedItems = dto.items.map((item, idx) => {
      const evalResult = this.evaluateAbnormal(item);
      return {
        parameterName: item.parameterName,
        value: item.value,
        unit: item.unit,
        refMin: item.refMin,
        refMax: item.refMax,
        refText: item.refText,
        isAbnormal: evalResult.isAbnormal,
        abnormalFlag: evalResult.abnormalFlag,
        sortOrder: idx + 1,
      };
    });

    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.labResult.findUnique({ where: { visitServiceId: dto.visitServiceId } });
      if (existing) {
        await tx.labResultItem.deleteMany({ where: { labResultId: existing.id } });
        return tx.labResult.update({
          where: { id: existing.id },
          data: {
            status,
            summaryNotes: dto.summaryNotes,
            enteredById: actor.userId,
            completedAt: status !== LabResultStatus.PENDING ? new Date() : null,
            items: { create: preparedItems },
          },
          include: { items: true },
        });
      }

      return tx.labResult.create({
        data: {
          visitServiceId: dto.visitServiceId,
          visitId: vs.visitId,
          patientId: vs.visit.patientId,
          enteredById: actor.userId,
          status,
          summaryNotes: dto.summaryNotes,
          completedAt: status !== LabResultStatus.PENDING ? new Date() : null,
          items: { create: preparedItems },
        },
        include: { items: true },
      });
    });

    if (status === LabResultStatus.COMPLETED || status === LabResultStatus.VERIFIED) {
      await this.prisma.visitService.update({
        where: { id: vs.id },
        data: { queueStatus: QueueStatus.DONE, completedAt: new Date() },
      });
      this.realtime.emitLabResultReady(vs.visit.branchId, vs.visitId, {
        labResultId: result.id,
        serviceName: vs.service.name,
      });
    }

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'SAVE_LAB_RESULT',
      entityType: 'LabResult',
      entityId: result.id,
      newValues: { visitServiceId: dto.visitServiceId, status, itemCount: preparedItems.length },
    });

    return result;
  }

  async uploadPdf(visitServiceId: string, buffer: Buffer, actor: AuthUser) {
    const vs = await this.prisma.visitService.findUnique({
      where: { id: visitServiceId },
      include: { visit: true },
    });
    if (!vs) throw new NotFoundException('Tahlil buyurtmasi topilmadi');

    const key = `lab-results/${vs.visitId}/${visitServiceId}.pdf`;
    await this.storageService.uploadBuffer(key, buffer, 'application/pdf');

    const result = await this.prisma.labResult.upsert({
      where: { visitServiceId },
      update: { pdfFileKey: key, status: LabResultStatus.COMPLETED, completedAt: new Date() },
      create: {
        visitServiceId,
        visitId: vs.visitId,
        patientId: vs.visit.patientId,
        enteredById: actor.userId,
        pdfFileKey: key,
        status: LabResultStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    await this.prisma.visitService.update({
      where: { id: visitServiceId },
      data: { queueStatus: QueueStatus.DONE, completedAt: new Date() },
    });

    this.realtime.emitLabResultReady(vs.visit.branchId, vs.visitId, { labResultId: result.id });
    return result;
  }
}

