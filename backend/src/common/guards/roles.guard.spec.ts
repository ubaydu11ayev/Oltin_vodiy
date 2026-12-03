import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  const mockContext = (role?: Role): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: role ? { userId: 'u1', role } : undefined }),
      }),
    }) as unknown as ExecutionContext;

  it('allows SUPER_ADMIN for any role requirement', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.CASHIER]);
    expect(guard.canActivate(mockContext(Role.SUPER_ADMIN))).toBe(true);
  });

  it('denies DOCTOR when only CASHIER is allowed', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.CASHIER]);
    expect(guard.canActivate(mockContext(Role.DOCTOR))).toBe(false);
  });

  it('allows matching role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.RECEPTIONIST, Role.CASHIER]);
    expect(guard.canActivate(mockContext(Role.RECEPTIONIST))).toBe(true);
  });
});

