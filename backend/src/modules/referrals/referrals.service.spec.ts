import { BadRequestException } from '@nestjs/common';
import { ReferralUrgency, Role } from '@prisma/client';
import { ReferralsService } from './referrals.service';

describe('ReferralsService', () => {
  const actor = { userId: 'doc1', username: 'dr.umid', role: Role.DOCTOR, branchId: 'b1', fullName: 'Dr Umid' };
  const mockVisits: any = { addServices: jest.fn() };
  const mockRealtime: any = { emitReferralCreated: jest.fn() };
  const mockAudit: any = { log: jest.fn() };

  it('requires either toDoctorId or toDepartment', async () => {
    const service = new ReferralsService({} as any, mockVisits, mockRealtime, mockAudit);
    await expect(
      service.create({ visitId: 'v1', reason: 'Tekshiruv' }, actor),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates referral, adds VisitService when serviceId provided, and emits WebSocket event', async () => {
    const mockPrisma: any = {
      visit: { findUnique: jest.fn().mockResolvedValue({ id: 'v1', patientId: 'p1', branchId: 'b1' }) },
      referral: {
        create: jest.fn().mockResolvedValue({
          id: 'ref-1',
          visitId: 'v1',
          patientId: 'p1',
          toDoctorId: 'doc2',
          urgency: ReferralUrgency.URGENT,
        }),
      },
    };
    const service = new ReferralsService(mockPrisma, mockVisits, mockRealtime, mockAudit);

    const res = await service.create(
      { visitId: 'v1', toDoctorId: 'doc2', serviceId: 'svc-card', urgency: ReferralUrgency.URGENT, reason: 'EKG' },
      actor,
    );

    expect(res.id).toBe('ref-1');
    expect(mockVisits.addServices).toHaveBeenCalled();
    expect(mockRealtime.emitReferralCreated).toHaveBeenCalledWith('doc2', 'b1', expect.any(Object));
  });
});

