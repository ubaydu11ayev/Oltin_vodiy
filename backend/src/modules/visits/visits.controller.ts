import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PaymentStatus, QueueStatus, Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AddVisitServicesDto, CreateVisitDto, UpdateQueueStatusDto } from './dto/visits.dto';
import { VisitsService } from './visits.service';

@ApiTags('Visits & Queue')
@ApiBearerAuth()
@Controller('visits')
export class VisitsController {
  constructor(private readonly visitsService: VisitsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Yangi tashrif yaratish va xizmatlarga navbat belgilash' })
  create(@Body() dto: CreateVisitDto, @CurrentUser() actor: AuthUser) {
    return this.visitsService.create(dto, actor);
  }

  @Get()
  @ApiOperation({ summary: 'Tashriflar ro‘yxati' })
  @ApiQuery({ name: 'paymentStatus', required: false, enum: PaymentStatus })
  @ApiQuery({ name: 'date', required: false })
  findAll(
    @CurrentUser() actor: AuthUser,
    @Query('paymentStatus') paymentStatus?: PaymentStatus,
    @Query('date') date?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.visitsService.findAll({
      branchId: actor.branchId,
      paymentStatus,
      date,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 25,
    });
  }

  @Get('journal')
  @ApiOperation({ summary: 'Ixcham bemorlar va navbatlar jurnali' })
  @ApiQuery({ name: 'q', required: false })
  getJournal(@CurrentUser() actor: AuthUser, @Query('q') q?: string) {
    return this.visitsService.getJournal(actor.branchId, q);
  }

  @Get('queue')
  @ApiOperation({ summary: 'Jonli navbat (shifokor yoki bo‘lim bo‘yicha)' })
  @ApiQuery({ name: 'doctorId', required: false })
  @ApiQuery({ name: 'department', required: false })
  @ApiQuery({ name: 'status', required: false, enum: QueueStatus })
  @ApiQuery({ name: 'date', required: false })
  getQueue(
    @CurrentUser() actor: AuthUser,
    @Query('doctorId') doctorId?: string,
    @Query('department') department?: string,
    @Query('status') status?: QueueStatus,
    @Query('date') date?: string,
  ) {
    return this.visitsService.getQueue({
      branchId: actor.branchId,
      doctorId,
      department,
      status,
      date,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Tashrifning to‘liq tafsiloti (kassa va shifokorlar uchun)' })
  findOne(@Param('id') id: string) {
    return this.visitsService.findOne(id);
  }

  @Post(':id/services')
  @Roles(Role.SUPER_ADMIN, Role.RECEPTIONIST, Role.DOCTOR)
  @ApiOperation({ summary: 'Mavjud tashrifga qo‘shimcha xizmat/tahlil qo‘shish' })
  addServices(
    @Param('id') id: string,
    @Body() dto: AddVisitServicesDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.visitsService.addServices(id, dto, actor);
  }

  @Patch('services/:visitServiceId/status')
  @ApiOperation({ summary: 'Navbat holatini yangilash (WAITING / IN_PROGRESS / DONE)' })
  updateQueueStatus(
    @Param('visitServiceId') visitServiceId: string,
    @Body() dto: UpdateQueueStatusDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.visitsService.updateQueueStatus(visitServiceId, dto, actor);
  }
}

