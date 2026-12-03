import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateServiceCategoryDto, CreateServiceDto, UpdateServiceDto } from './dto/services.dto';

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  getCategories() {
    return this.prisma.serviceCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  createCategory(dto: CreateServiceCategoryDto) {
    return this.prisma.serviceCategory.create({ data: dto });
  }

  findAll(categoryId?: string, includeInactive = false) {
    return this.prisma.service.findMany({
      where: {
        ...(categoryId ? { categoryId } : {}),
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        category: true,
        defaultDoctor: { select: { id: true, fullName: true, department: true, roomNumber: true } },
        labParameters: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
    });
  }

  async create(dto: CreateServiceDto, actor: AuthUser) {
    const { labParameters, ...serviceData } = dto;
    const created = await this.prisma.service.create({
      data: {
        ...serviceData,
        labParameters: labParameters?.length
          ? { create: labParameters.map((p, idx) => ({ ...p, sortOrder: p.sortOrder ?? idx + 1 })) }
          : undefined,
      },
      include: { category: true, labParameters: true },
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'CREATE_SERVICE',
      entityType: 'Service',
      entityId: created.id,
      newValues: { code: created.code, name: created.name, price: created.price },
    });

    return created;
  }

  async update(id: string, dto: UpdateServiceDto, actor: AuthUser) {
    const existing = await this.prisma.service.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Xizmat topilmadi');

    const { labParameters, ...serviceData } = dto;
    const updated = await this.prisma.$transaction(async (tx) => {
      if (labParameters) {
        await tx.labTestParameter.deleteMany({ where: { serviceId: id } });
      }
      return tx.service.update({
        where: { id },
        data: {
          ...serviceData,
          labParameters: labParameters?.length
            ? { create: labParameters.map((p, idx) => ({ ...p, sortOrder: p.sortOrder ?? idx + 1 })) }
            : undefined,
        },
        include: { category: true, labParameters: true },
      });
    });

    await this.auditService.log({
      userId: actor.userId,
      userRole: actor.role,
      action: 'UPDATE_SERVICE',
      entityType: 'Service',
      entityId: id,
      oldValues: { price: existing.price, isActive: existing.isActive },
      newValues: { price: updated.price, isActive: updated.isActive },
    });

    return updated;
  }
}

