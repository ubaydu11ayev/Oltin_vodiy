import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateUserDto, UpdateClinicSettingDto, UpdateUserDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users & Settings')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.RECEPTIONIST)
  @ApiOperation({ summary: 'Xodimlar ro‘yxati' })
  @ApiQuery({ name: 'role', required: false, enum: Role })
  @ApiQuery({ name: 'branchId', required: false })
  findAll(@Query('role') role?: Role, @Query('branchId') branchId?: string) {
    return this.usersService.findAll(role, branchId);
  }

  @Get('doctors')
  @ApiOperation({ summary: 'Faol shifokorlar ro‘yxati' })
  findDoctors(@Query('branchId') branchId?: string) {
    return this.usersService.findDoctors(branchId);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Yangi xodim yaratish' })
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthUser) {
    return this.usersService.create(dto, actor);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Xodim ma’lumotlarini yangilash' })
  update(@Param('id') id: string, @Body() dto: UpdateUserDto, @CurrentUser() actor: AuthUser) {
    return this.usersService.update(id, dto, actor);
  }

  @Get('branches')
  @ApiOperation({ summary: 'Filiallar va klinika sozlamalari' })
  getBranches() {
    return this.usersService.getBranches();
  }

  @Get('settings/:branchId')
  @ApiOperation({ summary: 'Filial sozlamalarini olish' })
  getSettings(@Param('branchId') branchId: string) {
    return this.usersService.getClinicSettings(branchId);
  }

  @Patch('settings/:branchId')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Filial sozlamalarini yangilash' })
  updateSettings(
    @Param('branchId') branchId: string,
    @Body() dto: UpdateClinicSettingDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.updateClinicSettings(branchId, dto, actor);
  }
}

