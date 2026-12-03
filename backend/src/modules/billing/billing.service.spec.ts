import { PaymentMethod, PaymentStatus, PaymentType, Role, TransactionStatus } from '@prisma/client';
import { BillingService } from './billing.service';

describe('BillingService', () => {
  const actor = { userId: 'cashier1', username: 'cashier', role: Role.CASHIER, branchId: 'b1', fullName: 'Cashier' };
  const mockRealtime: any = { emitPaymentCompleted: jest.fn() };
  const mockAudit: any = { log: jest.fn() };

  it('returns existing payment on duplicate idempotencyKey without double charging', async () => {
    const existing = { id: 'pay-1', idempotencyKey: 'idem-123', amount: 120000 };
    const mockPrisma: any = {
      payment: { findUnique: jest.fn().mockResolvedValue(existing) },
      $transaction: jest.fn(),
    };
    const service = new BillingService(mockPrisma, mockRealtime, mockAudit);

    const res = await service.createPayment(
      { visitId: 'v1', idempotencyKey: 'idem-123', amount: 120000, method: PaymentMethod.CASH },
      actor,
    );
    expect(res).toEqual(existing);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('processes full payment inside a transaction and marks visit PAID', async () => {
    const visit = { id: 'v1', branchId: 'b1', totalAmount: 150000, discountAmount: 0, paidAmount: 0 };
    const tx: any = {
      visit: {
        findUnique: jest.fn().mockResolvedValue(visit),
        update: jest.fn().mockResolvedValue({ ...visit, paidAmount: 150000, debtAmount: 0, paymentStatus: PaymentStatus.PAID }),
      },
      payment: {
        create: jest.fn().mockResolvedValue({ id: 'pay-2', receiptNumber: 'CHK-1', amount: 150000 }),
      },
    };
    const mockPrisma: any = {
      payment: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((cb: any) => cb(tx)),
    };

    const service = new BillingService(mockPrisma, mockRealtime, mockAudit);
    const res: any = await service.createPayment(
      { visitId: 'v1', idempotencyKey: 'idem-new', amount: 150000, method: PaymentMethod.CARD },
      actor,
    );

    expect(res.visit.paymentStatus).toBe(PaymentStatus.PAID);
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CREATE_PAYMENT' }));
    expect(mockRealtime.emitPaymentCompleted).toHaveBeenCalled();
  });

  it('refunds a completed payment and updates visit debt', async () => {
    const original = {
      id: 'pay-2',
      visitId: 'v1',
      branchId: 'b1',
      amount: 150000,
      method: PaymentMethod.CASH,
      type: PaymentType.PAYMENT,
      status: TransactionStatus.COMPLETED,
    };
    const visit = { id: 'v1', totalAmount: 150000, discountAmount: 0, paidAmount: 150000 };
    const tx: any = {
      payment: {
        findUnique: jest.fn().mockResolvedValue(original),
        update: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'ref-1', type: PaymentType.REFUND, amount: 150000 }),
      },
      visit: {
        findUnique: jest.fn().mockResolvedValue(visit),
        update: jest.fn(),
      },
    };
    const mockPrisma: any = { $transaction: jest.fn((cb: any) => cb(tx)) };
    const service = new BillingService(mockPrisma, mockRealtime, mockAudit);

    const res = await service.refundPayment('pay-2', { reason: 'Bemor bekor qildi' }, actor);
    expect(res.type).toBe(PaymentType.REFUND);
    expect(tx.visit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ paidAmount: 0, debtAmount: 150000, paymentStatus: PaymentStatus.REFUNDED }),
      }),
    );
  });
});

