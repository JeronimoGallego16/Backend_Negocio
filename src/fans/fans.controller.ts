import { Body, Controller, Get, Patch, Post, Req } from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/guards/security.guard';
import { UpdateFanDto } from './dto/update-fan.dto';
import { Fan } from './entities/fan.entity';
import { FansService } from './fans.service';

@Controller('fans/me')
export class FansController {
  constructor(private readonly fans: FansService) {}

  @Post()
  create(@Req() request: AuthenticatedRequest): Promise<Fan> {
    return this.fans.create(request.authenticatedUserId);
  }

  @Get()
  findOwn(@Req() request: AuthenticatedRequest): Promise<Fan> {
    return this.fans.findOwn(request.authenticatedUserId);
  }

  @Patch()
  setActive(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateFanDto,
  ): Promise<Fan> {
    return this.fans.setActive(request.authenticatedUserId, dto.isActive);
  }
}
