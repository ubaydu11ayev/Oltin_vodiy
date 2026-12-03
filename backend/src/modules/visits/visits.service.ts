import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentStatus, Prisma, QueueStatus, VisitStatus } from '@prisma/client';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { AuditService } from '../audit/audit.service';
import { AddVisitServicesDto, CreateVisitDto, UpdateQueueStatusDto } from './dto/visits.dto';

@Injectable()
export class VisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly auditService: AuditService,
  ) {}

  private async generateVisitNumber(): Promise<string> {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const count = await this.prisma.visit.count({
      where: { createdAt: { gte: startOfDay } },
    });
    return `V-${dateStr}-${String(count + 1).padStart(3, '0')}`;
  }

  private async nextQueueNumber(department?: string | null, doctorId?: string | null): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const count = await this.prisma.visitService.count({
      where: {
        createdAt: { gte: startOfDay },
        ...(doctorId ? { assignedDoctorId: doctorId } : department ? { department } : {}),
      },
    });
    return count + 1;
  }

  async create(dto: CreateVisitDto, actor: AuthUser) {
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) throw new NotFoundException('Bemor topilmadi');

    const serviceIds = dto.services.map((s) => s.serviceId);
    const catalogServices = await this.prisma.service.findMany({
      where: { id: { in: serviceIds }, isActive: true },
    });
    const serviceMap = new Map(catalogServices.map((s) => [s.id, s]));

    if (catalogServices.length === 0) {
      throw new NotFoundException('Tanlangan xizmatlar topilmadi');
    }

    const visitNumber = await this.generateVisitNumber();

    let totalAmount = 0;
    let totalDiscount = 0;
    const preparedItems: Prisma.VisitServiceCreateWithoutVisitInput[] = [];

    for (const item of dto.services) {
      const svc = serviceMap.get(item.serviceId);
      if (!svc) throw new NotFoundException(`Xizmat topilmadi: ${item.serviceId}`);
      const doctorId = item.assignedDoctorId ?? svc.defaultDoctorId ?? null;
      const queueNumber = await this.nextQueueNumber(svc.department, doctorId);
      const price = Number(svc.price);
      const discount = Number(item.discount ?? 0);
      totalAmount += price;
      totalDiscount += discount;

      preparedItems.push({
        service: { connect: { id: svc.id } },
        assignedDoctor: doctorId ? { connect: { id: doctorId } } : undefined,
        orderedBy: { connect: { id: actor.userId } },
        department: svc.department,
        queueNumber,
        priceAtTime: price,
        discount,
        notes: item.notes,
      });
    }

    const netTotal = Math.max(0, totalAmount - totalDiscount);

    const visit = await this.prisma.visit.create({
      data: {
        visitNumber,
        patientId: dto.patientId,
        branchId: actor.branchId,
        createdById: actor.userId,
        chiefComplaint: dto.chiefComplaint,
        notes: dto.notes,
        totalAmount,
        discountAmount: totalDiscount,
        debtAmount: netTotal,
        services: { create: preparedItems },
      },
      include: {
        patient: { select: { id: true, cardNumber: true, fullName: true, phone: true } },
        services: {
          include: {
            service: true,
            assignedDoctor: { select: { id: true, fullName: true, roomNumber: true } },
          },
        },
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'CREATE_VISIT',
      entityType: 'Visit',
      entityId: visit.id,
      newValues: { visitNumber: visit.visitNumber, patientId: visit.patientId, totalAmount: netTotal },
    });

    for (const vs of visit.services) {
      this.realtime.emitQueueUpdate({
        branchId: actor.branchId,
        doctorId: vs.assignedDoctorId,
        department: vs.department,
        payload: { type: 'VISIT_CREATED', visitId: visit.id, visitService: vs },
      });
    }

    return visit;
  }

  async addServices(visitId: string, dto: AddVisitServicesDto, actor: AuthUser) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId } });
    if (!visit) throw new NotFoundException('Tashrif topilmadi');

    const serviceIds = dto.services.map((s) => s.serviceId);
    const catalogServices = await this.prisma.service.findMany({
      where: { id: { in: serviceIds }, isActive: true },
    });
    const serviceMap = new Map(catalogServices.map((s) => [s.id, s]));

    let addedAmount = 0;
    let addedDiscount = 0;
    const createdItems = [];

    for (const item of dto.services) {
      const svc = serviceMap.get(item.serviceId);
      if (!svc) throw new NotFoundException(`Xizmat topilmadi: ${item.serviceId}`);
      const doctorId = item.assignedDoctorId ?? svc.defaultDoctorId ?? null;
      const queueNumber = await this.nextQueueNumber(svc.department, doctorId);
      const price = Number(svc.price);
      const discount = Number(item.discount ?? 0);
      addedAmount += price;
      addedDiscount += discount;

      const vs = await this.prisma.visitService.create({
        data: {
          visitId,
          serviceId: svc.id,
          assignedDoctorId: doctorId,
          orderedById: actor.userId,
          department: svc.department,
          queueNumber,
          priceAtTime: price,
          discount,
          notes: item.notes,
        },
        include: { service: true, assignedDoctor: { select: { id: true, fullName: true } } },
      });
      createdItems.push(vs);
    }

    const newTotal = Number(visit.totalAmount) + addedAmount;
    const newDiscount = Number(visit.discountAmount) + addedDiscount;
    const newDebt = Math.max(0, newTotal - newDiscount - Number(visit.paidAmount));
    const paymentStatus =
      newDebt === 0 && Number(visit.paidAmount) > 0
        ? PaymentStatus.PAID
        : Number(visit.paidAmount) > 0
          ? PaymentStatus.PARTIAL
          : PaymentStatus.UNPAID;

    await this.prisma.visit.update({
      where: { id: visitId },
      data: {
        totalAmount: newTotal,
        discountAmount: newDiscount,
        debtAmount: newDebt,
        paymentStatus,
      },
    });

    for (const vs of createdItems) {
      this.realtime.emitQueueUpdate({
        branchId: visit.branchId,
        doctorId: vs.assignedDoctorId,
        department: vs.department,
        payload: { type: 'SERVICE_ADDED', visitId, visitService: vs },
      });
    }

    return { added: createdItems, totalAmount: newTotal, debtAmount: newDebt };
  }

  async updateQueueStatus(visitServiceId: string, dto: UpdateQueueStatusDto, actor: AuthUser) {
    const vs = await this.prisma.visitService.findUnique({
      where: { id: visitServiceId },
      include: { visit: true },
    });
    if (!vs) throw new NotFoundException('Navbat yozuvi topilmadi');

    const updated = await this.prisma.visitService.update({
      where: { id: visitServiceId },
      data: {
        queueStatus: dto.queueStatus,
        startedAt: dto.queueStatus === QueueStatus.IN_PROGRESS ? new Date() : vs.startedAt,
        completedAt: dto.queueStatus === QueueStatus.DONE ? new Date() : vs.completedAt,
      },
      include: { service: true, visit: { include: { patient: true } } },
    });

    const siblingStatuses = await this.prisma.visitService.findMany({
      where: { visitId: vs.visitId },
      select: { queueStatus: true },
    });
    const allDone = siblingStatuses.every(
      (s) => s.queueStatus === QueueStatus.DONE || s.queueStatus === QueueStatus.CANCELLED,
    );
    await this.prisma.visit.update({
      where: { id: vs.visitId },
      data: {
        status: allDone ? VisitStatus.COMPLETED : VisitStatus.IN_PROGRESS,
        completedAt: allDone ? new Date() : null,
      },
    });

    this.realtime.emitQueueUpdate({
      branchId: vs.visit.branchId,
      doctorId: vs.assignedDoctorId,
      department: vs.department,
      payload: { type: 'STATUS_CHANGED', visitServiceId, queueStatus: dto.queueStatus },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'UPDATE_QUEUE_STATUS',
      entityType: 'VisitService',
      entityId: visitServiceId,
      oldValues: { queueStatus: vs.queueStatus },
      newValues: { queueStatus: dto.queueStatus },
    });

    return updated;
  }

  async getQueue(params: {
    branchId: string;
    doctorId?: string;
    department?: string;
    status?: QueueStatus;
    date?: string;
  }) {
    const targetDate = params.date ? new Date(params.date) : new Date();
    const start = new Date(targetDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(targetDate);
    end.setHours(23, 59, 59, 999);

    return this.prisma.visitService.findMany({
      where: {
        visit: { branchId: params.branchId },
        createdAt: { gte: start, lte: end },
        ...(params.doctorId ? { assignedDoctorId: params.doctorId } : {}),
        ...(params.department ? { department: params.department } : {}),
        ...(params.status ? { queueStatus: params.status } : {}),
      },
      include: {
        service: true,
        assignedDoctor: { select: { id: true, fullName: true, roomNumber: true, specialization: true } },
        visit: {
          include: {
            patient: {
              select: {
                id: true,
                cardNumber: true,
                fullName: true,
                phone: true,
                gender: true,
                dateOfBirth: true,
                allergies: true,
                bloodType: true,
              },
            },
          },
        },
        labResult: { select: { id: true, status: true } },
        consultation: { select: { id: true, icd10Code: true, diagnosis: true } },
      },
      orderBy: [{ queueNumber: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async getJournal(branchId: string, q?: string, limit = 100) {
    const visits = await this.prisma.visit.findMany({
      where: { branchId },
      include: {
        patient: true,
        services: {
          include: {
            service: true,
            assignedDoctor: { select: { id: true, fullName: true, roomNumber: true } },
          },
        },
        consultations: {
          include: { doctor: { select: { id: true, fullName: true } } },
        },
        labResults: { include: { items: true } },
        prescriptions: { include: { items: true } },
      },
      orderBy: { visitDate: 'desc' },
      take: limit,
    });

    if (!q?.trim()) return visits;
    const term = q.trim().toLowerCase();
    return visits.filter(
      (v: any) =>
        v.visitNumber?.toLowerCase().includes(term) ||
        v.patient?.fullName?.toLowerCase().includes(term) ||
        v.patient?.cardNumber?.toLowerCase().includes(term) ||
        v.patient?.phone?.toLowerCase().includes(term),
    );
  }

  async findAll(params: { branchId: string; paymentStatus?: PaymentStatus; date?: string; page?: number; limit?: number }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 25));
    const where: Prisma.VisitWhereInput = {
      branchId: params.branchId,
      ...(params.paymentStatus ? { paymentStatus: params.paymentStatus } : {}),
    };

    if (params.date) {
      const start = new Date(params.date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(params.date);
      end.setHours(23, 59, 59, 999);
      where.visitDate = { gte: start, lte: end };
    }

    const [items, total] = await Promise.all([
      this.prisma.visit.findMany({
        where,
        include: {
          patient: { select: { id: true, cardNumber: true, fullName: true, phone: true, telegramChatId: true } },
          services: { include: { service: true, assignedDoctor: { select: { id: true, fullName: true } } } },
        },
        orderBy: { visitDate: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.visit.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id },
      include: {
        patient: true,
        branch: { include: { settings: true } },
        services: {
          include: {
            service: true,
            assignedDoctor: { select: { id: true, fullName: true, specialization: true, roomNumber: true } },
          },
        },
        labResults: {
          include: {
            items: { orderBy: { sortOrder: 'asc' } },
            visitService: { include: { service: true } },
            enteredBy: { select: { id: true, fullName: true } },
          },
        },
        consultations: {
          include: {
            doctor: { select: { id: true, fullName: true, specialization: true } },
            prescriptions: { include: { items: true } },
          },
        },
        prescriptions: {
          include: {
            doctor: { select: { id: true, fullName: true, specialization: true } },
            items: true,
          },
        },
        referrals: {
          include: {
            fromDoctor: { select: { id: true, fullName: true } },
            toDoctor: { select: { id: true, fullName: true } },
          },
        },
        payments: {
          include: { cashier: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!visit) throw new NotFoundException('Tashrif topilmadi');
    return visit;
  }
}

