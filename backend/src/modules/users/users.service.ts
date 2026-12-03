import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { CreateUserDto, UpdateClinicSettingDto, UpdateUserDto } from './dto/users.dto';

const SAFE_USER_SELECT = {
  id: true,
  branchId: true,
  username: true,
  email: true,
  phone: true,
  fullName: true,
  role: true,
  department: true,
  specialization: true,
  roomNumber: true,
  commissionPercent: true,
  schedule: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  branch: { select: { id: true, name: true, code: true } },
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(role?: Role, branchId?: string) {
    return this.prisma.user.findMany({
      where: {
        ...(role ? { role } : {}),
        ...(branchId ? { branchId } : {}),
      },
      select: SAFE_USER_SELECT,
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
  }

  async findDoctors(branchId?: string) {
    return this.prisma.user.findMany({
      where: {
        role: Role.DOCTOR,
        isActive: true,
        ...(branchId ? { branchId } : {}),
      },
      select: SAFE_USER_SELECT,
      orderBy: { fullName: 'asc' },
    });
  }

  async create(dto: CreateUserDto, actor: AuthUser) {
    const existing = await this.prisma.user.findUnique({ where: { username: dto.username } });
    if (existing) {
      throw new ConflictException('Bu username allaqachon mavjud');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        branchId: dto.branchId,
        username: dto.username,
        passwordHash,
        fullName: dto.fullName,
        role: dto.role,
        email: dto.email,
        phone: dto.phone,
        department: dto.department,
        specialization: dto.specialization,
        roomNumber: dto.roomNumber,
        commissionPercent: dto.commissionPercent ?? 0,
        schedule: dto.schedule ? (dto.schedule as Prisma.InputJsonValue) : undefined,
      },
      select: SAFE_USER_SELECT,
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'CREATE_USER',
      entityType: 'User',
      entityId: created.id,
      newValues: { username: created.username, role: created.role, fullName: created.fullName },
    });

    return created;
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Xodim topilmadi');
    }

    const data: Prisma.UserUpdateInput = {
      fullName: dto.fullName,
      role: dto.role,
      email: dto.email,
      phone: dto.phone,
      department: dto.department,
      specialization: dto.specialization,
      roomNumber: dto.roomNumber,
      commissionPercent: dto.commissionPercent,
      schedule: dto.schedule ? (dto.schedule as Prisma.InputJsonValue) : undefined,
      isActive: dto.isActive,
    };

    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      select: SAFE_USER_SELECT,
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'UPDATE_USER',
      entityType: 'User',
      entityId: id,
      oldValues: { role: existing.role, isActive: existing.isActive, fullName: existing.fullName },
      newValues: { role: updated.role, isActive: updated.isActive, fullName: updated.fullName },
    });

    return updated;
  }

  async getBranches() {
    return this.prisma.branch.findMany({
      include: { settings: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getClinicSettings(branchId: string) {
    return this.prisma.clinicSetting.findUnique({ where: { branchId } });
  }

  async updateClinicSettings(branchId: string, dto: UpdateClinicSettingDto, actor: AuthUser) {
    const oldSettings = await this.prisma.clinicSetting.findUnique({ where: { branchId } });
    const updated = await this.prisma.clinicSetting.upsert({
      where: { branchId },
      update: dto,
      create: {
        branchId,
        clinicName: dto.clinicName || 'Oltin Vodiy Tibbiyot Markazi',
        ...dto,
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'UPDATE_CLINIC_SETTINGS',
      entityType: 'ClinicSetting',
      entityId: updated.id,
      oldValues: oldSettings,
      newValues: updated,
    });

    return updated;
  }
}

