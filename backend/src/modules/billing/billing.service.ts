import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentStatus, PaymentType, Prisma, TransactionStatus } from '@prisma/client';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreatePaymentDto, RefundPaymentDto } from './dto/billing.dto';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly auditService: AuditService,
    private readonly notificationsService?: NotificationsService,
  ) {}

  private generateReceiptNumber(): string {
    const now = new Date();
    const stamp = now.toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
    const rand = Math.floor(100 + Math.random() * 900);
    return `CHK-${stamp}-${rand}`;
  }

  async getCheckoutSummary(visitId: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        patient: true,
        branch: { include: { settings: true } },
        services: {
          include: {
            service: true,
            assignedDoctor: { select: { id: true, fullName: true, specialization: true } },
          },
        },
        labResults: {
          include: {
            items: { orderBy: { sortOrder: 'asc' } },
            visitService: { include: { service: true } },
          },
        },
        consultations: {
          include: {
            doctor: { select: { id: true, fullName: true, specialization: true } },
          },
        },
        prescriptions: {
          include: {
            doctor: { select: { id: true, fullName: true, specialization: true } },
            items: true,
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

  async createPayment(dto: CreatePaymentDto, actor: AuthUser) {
    const existingIdempotent = await this.prisma.payment.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
    });
    if (existingIdempotent) {
      return existingIdempotent;
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const visit = await tx.visit.findUnique({ where: { id: dto.visitId } });
      if (!visit) throw new NotFoundException('Tashrif topilmadi');

      const extraDiscount = Number(dto.additionalDiscount ?? 0);
      const newDiscount = Number(visit.discountAmount) + extraDiscount;
      const netTotal = Math.max(0, Number(visit.totalAmount) - newDiscount);
      const newPaid = Number(visit.paidAmount) + Number(dto.amount);
      const newDebt = Math.max(0, netTotal - newPaid);

      const paymentStatus =
        newDebt <= 0
          ? PaymentStatus.PAID
          : newPaid > 0
            ? PaymentStatus.PARTIAL
            : PaymentStatus.UNPAID;

      const payment = await tx.payment.create({
        data: {
          receiptNumber: this.generateReceiptNumber(),
          idempotencyKey: dto.idempotencyKey,
          visitId: dto.visitId,
          branchId: visit.branchId,
          cashierId: actor.userId,
          amount: dto.amount,
          method: dto.method,
          splitDetails: dto.splitDetails ? (dto.splitDetails as Prisma.InputJsonValue) : undefined,
          type: PaymentType.PAYMENT,
          status: TransactionStatus.COMPLETED,
          notes: dto.notes,
        },
      });

      const updatedVisit = await tx.visit.update({
        where: { id: dto.visitId },
        data: {
          discountAmount: newDiscount,
          paidAmount: newPaid,
          debtAmount: newDebt,
          paymentStatus,
        },
      });

      return { payment, visit: updatedVisit };
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'CREATE_PAYMENT',
      entityType: 'Payment',
      entityId: result.payment.id,
      newValues: {
        visitId: dto.visitId,
        amount: dto.amount,
        method: dto.method,
        receiptNumber: result.payment.receiptNumber,
      },
    });

    this.realtime.emitPaymentCompleted(result.visit.branchId, dto.visitId, {
      paymentId: result.payment.id,
      paymentStatus: result.visit.paymentStatus,
    });

    if (result.visit.paymentStatus === PaymentStatus.PAID && this.notificationsService) {
      this.notificationsService.enqueueVisitDelivery(dto.visitId).catch(() => undefined);
    }

    return result;
  }

  async refundPayment(paymentId: string, dto: RefundPaymentDto, actor: AuthUser) {
    const result = await this.prisma.$transaction(async (tx) => {
      const original = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!original) throw new NotFoundException('To‘lov topilmadi');
      if (original.type !== PaymentType.PAYMENT || original.status !== TransactionStatus.COMPLETED) {
        throw new BadRequestException('Faqat yakunlangan to‘lovni qaytarish mumkin');
      }

      const visit = await tx.visit.findUnique({ where: { id: original.visitId } });
      if (!visit) throw new NotFoundException('Tashrif topilmadi');

      await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: TransactionStatus.REFUNDED,
          refundReason: dto.reason,
          refundedById: actor.userId,
        },
      });

      const refundRecord = await tx.payment.create({
        data: {
          receiptNumber: this.generateReceiptNumber(),
          idempotencyKey: `refund-${paymentId}-${Date.now()}`,
          visitId: original.visitId,
          branchId: original.branchId,
          cashierId: actor.userId,
          amount: original.amount,
          method: original.method,
          type: PaymentType.REFUND,
          status: TransactionStatus.COMPLETED,
          refundReason: dto.reason,
          refundedById: actor.userId,
        },
      });

      const newPaid = Math.max(0, Number(visit.paidAmount) - Number(original.amount));
      const netTotal = Math.max(0, Number(visit.totalAmount) - Number(visit.discountAmount));
      const newDebt = Math.max(0, netTotal - newPaid);
      const paymentStatus = newPaid === 0 ? PaymentStatus.REFUNDED : PaymentStatus.PARTIAL;

      await tx.visit.update({
        where: { id: visit.id },
        data: { paidAmount: newPaid, debtAmount: newDebt, paymentStatus },
      });

      return { original, refundRecord };
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'REFUND_PAYMENT',
      entityType: 'Payment',
      entityId: paymentId,
      oldValues: { status: TransactionStatus.COMPLETED, amount: result.original.amount },
      newValues: { status: TransactionStatus.REFUNDED, reason: dto.reason },
    });

    return result.refundRecord;
  }
}

