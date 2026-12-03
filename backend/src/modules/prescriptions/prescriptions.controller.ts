import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreatePrescriptionDto } from './dto/prescriptions.dto';
import { PrescriptionsService } from './prescriptions.service';

@ApiTags('Prescriptions')
@ApiBearerAuth()
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR)
  @ApiOperation({ summary: 'Yangi retsept yozish' })
  create(@Body() dto: CreatePrescriptionDto, @CurrentUser() actor: AuthUser) {
    return this.prescriptionsService.create(dto, actor);
  }

  @Get('patient/:patientId')
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR, Role.CASHIER, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Bemor retseptlari tarixi' })
  findByPatient(@Param('patientId') patientId: string) {
    return this.prescriptionsService.findByPatient(patientId);
  }
}

