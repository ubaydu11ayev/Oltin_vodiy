import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateReferralDto, UpdateReferralStatusDto } from './dto/referrals.dto';
import { ReferralsService } from './referrals.service';

@ApiTags('Referrals')
@ApiBearerAuth()
@Controller('referrals')
export class ReferralsController {
  constructor(private readonly referralsService: ReferralsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR)
  @ApiOperation({ summary: 'Bemorni boshqa shifokor yoki bo‘limga yo‘llash' })
  create(@Body() dto: CreateReferralDto, @CurrentUser() actor: AuthUser) {
    return this.referralsService.create(dto, actor);
  }

  @Get('incoming')
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR)
  @ApiOperation({ summary: 'Shifokorga kelgan yo‘llanmalar ro‘yxati' })
  getIncoming(@CurrentUser() actor: AuthUser) {
    return this.referralsService.getIncoming(actor);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.DOCTOR)
  @ApiOperation({ summary: 'Yo‘llanma holatini yangilash' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateReferralStatusDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.referralsService.updateStatus(id, dto, actor);
  }
}

