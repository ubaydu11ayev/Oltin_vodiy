import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { SaveLabResultDto } from './dto/lab.dto';
import { LabService } from './lab.service';

@ApiTags('Laboratory')
@ApiBearerAuth()
@Controller('lab')
export class LabController {
  constructor(private readonly labService: LabService) {}

  @Get('queue')
  @Roles(Role.SUPER_ADMIN, Role.LAB_TECH, Role.DOCTOR)
  @ApiOperation({ summary: 'Laboratoriya tahlillari navbati' })
  getQueue(@CurrentUser() actor: AuthUser) {
    return this.labService.getQueue(actor.branchId);
  }

  @Post('results')
  @Roles(Role.SUPER_ADMIN, Role.LAB_TECH)
  @ApiOperation({ summary: 'Laboratoriya tahlili natijalarini kiritish/yangilash' })
  saveResult(@Body() dto: SaveLabResultDto, @CurrentUser() actor: AuthUser) {
    return this.labService.saveResult(dto, actor);
  }

  @Post('results/:visitServiceId/pdf')
  @Roles(Role.SUPER_ADMIN, Role.LAB_TECH)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Tayyor laboratoriya PDF natijasini yuklash' })
  uploadPdf(
    @Param('visitServiceId') visitServiceId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.labService.uploadPdf(visitServiceId, file.buffer, actor);
  }
}

