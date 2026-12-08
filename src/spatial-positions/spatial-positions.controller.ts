import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ServiceRoute } from '../common/guards/service-token.guard';
import { TrackingTokenGuard } from './tracking-token.guard';
import { CreateSpatialPositionDto } from './dto/create-spatial-position.dto';
import { PositionFilterDto } from './dto/position-filter.dto';
import { SpatialPosition } from './entities/spatial-position.entity';
import { PositionsGateway } from './positions.gateway';
import { SpatialPositionsService } from './spatial-positions.service';
import { CreatePositionBatchDto } from './dto/create-position-batch.dto';
import { TrackingService } from './tracking.service';

@Controller()
export class SpatialPositionsController {
  constructor(
    private readonly positions: SpatialPositionsService,
    private readonly gateway: PositionsGateway,
    private readonly tracking: TrackingService,
  ) {}

  @Post('spatial-positions')
  @ServiceRoute()
  @UseGuards(TrackingTokenGuard)
  async create(
    @Body() dto: CreateSpatialPositionDto,
  ): Promise<SpatialPosition> {
    const position = await this.positions.create(dto);
    await this.gateway.emitPosition(position);
    return position;
  }

  @Post('spatial-positions/batch')
  @ServiceRoute()
  @UseGuards(TrackingTokenGuard)
  async createBatch(@Body() dto: CreatePositionBatchDto): Promise<SpatialPosition[]> {
    const snapshot = await this.tracking.snapshot(dto.positions[0].matchId);
    const positions = await this.positions.createBatch(dto.positions);
    await this.gateway.emitPositions(positions, snapshot);
    return positions;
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
