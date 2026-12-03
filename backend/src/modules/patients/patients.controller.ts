import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { CreatePatientDto, UpdatePatientDto } from './dto/patients.dto';
import { PatientsService } from './patients.service';

@ApiTags('Patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Yangi bemor ro‘yxatga olish (dublikat tekshiruvi va QR karta bilan)' })
  create(@Body() dto: CreatePatientDto, @CurrentUser() actor: AuthUser) {
    return this.patientsService.create(dto, actor);
  }

  @Get()
  @ApiOperation({ summary: 'Bemorlarni qidirish (ism, telefon, karta raqami, pasport)' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  search(
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.patientsService.search(q, page ? Number(page) : 1, limit ? Number(limit) : 20);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Bemor profili va QR kodi' })
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.patientsService.findOne(id, actor);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Bemor ma’lumotlarini tahrirlash' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePatientDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.patientsService.update(id, dto, actor);
  }

  @Post(':id/photo')
  @Roles(Role.SUPER_ADMIN, Role.RECEPTIONIST)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Bemor rasmini yuklash (MinIO)' })
  uploadPhoto(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.patientsService.uploadPhoto(id, file.buffer, file.mimetype, actor);
  }
}

