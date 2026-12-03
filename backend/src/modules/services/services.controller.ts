import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateServiceCategoryDto, CreateServiceDto, UpdateServiceDto } from './dto/services.dto';
import { ServicesService } from './services.service';

@ApiTags('Services')
@ApiBearerAuth()
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Xizmat toifalari' })
  getCategories() {
    return this.servicesService.getCategories();
  }

  @Post('categories')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Yangi xizmat toifasi qo‘shish' })
  createCategory(@Body() dto: CreateServiceCategoryDto) {
    return this.servicesService.createCategory(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Barcha xizmatlar katalogi' })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'includeInactive', required: false })
  findAll(
    @Query('categoryId') categoryId?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.servicesService.findAll(categoryId, includeInactive === 'true');
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Yangi xizmat yaratish' })
  create(@Body() dto: CreateServiceDto, @CurrentUser() actor: AuthUser) {
    return this.servicesService.create(dto, actor);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Xizmat narxi yoki parametrlarini tahrirlash' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateServiceDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.servicesService.update(id, dto, actor);
  }
}

