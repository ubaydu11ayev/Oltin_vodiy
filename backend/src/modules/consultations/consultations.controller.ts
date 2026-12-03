import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { ConsultationsService } from './consultations.service';
import { SaveConsultationDto } from './dto/consultations.dto';

@ApiTags('Consultations & EMR')
@ApiBearerAuth()
@Controller('consultations')
export class ConsultationsController {
  constructor(private readonly consultationsService: ConsultationsService) {}

  @Get('icd10')
  @ApiOperation({ summary: 'ICD-10 kasallik kodlarini qidirish' })
  @ApiQuery({ name: 'q', required: false })
  searchIcd10(@Query('q') q?: string) {
    return this.consultationsService.searchIcd10(q);
  }

  @Get('patient/:patientId/timeline')
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR, Role.RECEPTIONIST, Role.CASHIER)
  @ApiOperation({ summary: 'Bemorning barcha shifokorlar va bo‘limlardagi to‘liq tibbiy tarixi' })
  getPatientTimeline(@Param('patientId') patientId: string, @CurrentUser() actor: AuthUser) {
    return this.consultationsService.getPatientTimeline(patientId, actor);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR)
  @ApiOperation({ summary: 'Shifokor ko‘rigi va tashxisini saqlash' })
  saveConsultation(@Body() dto: SaveConsultationDto, @CurrentUser() actor: AuthUser) {
    return this.consultationsService.saveConsultation(dto, actor);
  }

  @Post(':id/attachments')
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Ko‘rikka fayl/rasm biriktirish' })
  attachFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.consultationsService.attachFile(id, file, actor);
  }
}

