import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/auth.decorators';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Public()
  @Get()
  @ApiOperation({ summary: 'Server holatini tekshirish' })
  check() {
    return {
      status: 'ok',
      service: 'oltin-vodiy-clinic-api',
      timestamp: new Date().toISOString(),
    };
  }
}

