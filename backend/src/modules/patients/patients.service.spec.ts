import { ConflictException } from '@nestjs/common';
import { Gender, Role } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { CryptoService } from '../../common/crypto/crypto.service';
import { PatientsService } from './patients.service';

describe('PatientsService', () => {
  const crypto = new CryptoService(new ConfigService({}));
  const mockPrisma: any = {
    patient: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn().mockResolvedValue(1),
      create: jest.fn(),
    },
  };
  const mockAudit: any = { log: jest.fn() };
  const mockStorage: any = { uploadBuffer: jest.fn() };
  const service = new PatientsService(mockPrisma, crypto, mockAudit, mockStorage);
  const actor = { userId: 'u1', username: 'rec', role: Role.RECEPTIONIST, branchId: 'b1', fullName: 'Rec' };

  beforeEach(() => jest.clearAllMocks());

  it('normalizes 9-digit Uzbek phone numbers to +998 format', () => {
    expect(service.normalizePhone('90 123-45-67')).toBe('+998901234567');
  });

  it('throws ConflictException when duplicate passport hash is detected', async () => {
    mockPrisma.patient.findUnique.mockResolvedValue({ id: 'p1', cardNumber: 'OV-2026-00001' });

    await expect(
      service.create(
        { fullName: 'Test User', gender: Gender.MALE, phone: '901234567', passportNumber: 'AA1234567' },
        actor,
      ),
    ).rejects.toThrow(ConflictException);
  });
});

