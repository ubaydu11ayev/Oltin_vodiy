import { AbnormalFlag } from '@prisma/client';
import { LabService } from './lab.service';

describe('LabService', () => {
  const service = new LabService({} as any, {} as any, {} as any, {} as any);

  it('flags LOW when numeric value is below refMin', () => {
    expect(service.evaluateAbnormal({ value: '105', refMin: 120, refMax: 160 })).toEqual({
      isAbnormal: true,
      abnormalFlag: AbnormalFlag.LOW,
    });
  });

  it('flags HIGH when numeric value exceeds refMax', () => {
    expect(service.evaluateAbnormal({ value: '12.5', refMin: 4.0, refMax: 9.0 })).toEqual({
      isAbnormal: true,
      abnormalFlag: AbnormalFlag.HIGH,
    });
  });

  it('marks NORMAL when within range', () => {
    expect(service.evaluateAbnormal({ value: '140', refMin: 120, refMax: 160 })).toEqual({
      isAbnormal: false,
      abnormalFlag: AbnormalFlag.NORMAL,
    });
  });
});

