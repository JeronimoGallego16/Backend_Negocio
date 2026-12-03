import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CreateSpatialPositionDto } from './dto/create-spatial-position.dto';
import { PositionFilterDto } from './dto/position-filter.dto';
import { SpatialPosition } from './entities/spatial-position.entity';
import { PositionsGateway } from './positions.gateway';
import { SpatialPositionsService } from './spatial-positions.service';

@Controller()
export class SpatialPositionsController {
  constructor(
    private readonly positions: SpatialPositionsService,
    private readonly gateway: PositionsGateway,
  ) {}

  @Post('spatial-positions')
  async create(
    @Body() dto: CreateSpatialPositionDto,
  ): Promise<SpatialPosition> {
    const position = await this.positions.create(dto);
    await this.gateway.emitPosition(position);
    return position;
  }

  @Get('matches/:matchId/positions/latest')
  findLatest(
    @Param('matchId', ParseIntPipe) matchId: number,
    @Query() filter: PositionFilterDto,
  ): Promise<SpatialPosition> {
    return this.positions.findLatest(matchId, filter);
  }

  @Get('matches/:matchId/positions')
  findByMatch(
    @Param('matchId', ParseIntPipe) matchId: number,
    @Query() filter: PositionFilterDto,
  ): Promise<SpatialPosition[]> {
    return this.positions.findByMatch(matchId, filter);
  }
}
