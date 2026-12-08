import { Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { BallsService } from '../balls/balls.service';
import { ApplicationError, ApplicationErrorCode, ApplicationErrors } from '../common/errors/application-error';
import { ServiceRoute } from '../common/guards/service-token.guard';
import { PositionsGateway } from './positions.gateway';
import { TrackingService } from './tracking.service';
import { TrackingTokenGuard } from './tracking-token.guard';

@Controller('internal/tracking')
@ServiceRoute()
@UseGuards(TrackingTokenGuard)
export class InternalTrackingController {
  constructor(
    private readonly gateway: PositionsGateway,
    private readonly tracking: TrackingService,
    private readonly balls: BallsService,
  ) {}

  @Get('matches')
  watchedMatches(): Promise<number[]> {
    return this.gateway.watchedActiveMatchIds();
  }

  @Post('matches/:matchId/prepare')
  async prepare(@Param('matchId', ParseIntPipe) matchId: number) {
    let snapshot = await this.tracking.snapshot(matchId);
    if (snapshot.state.trim().toUpperCase() !== 'ACTIVE') {
      throw ApplicationErrors.invalidInput('Positions can only be recorded for an active match');
    }
    if (!snapshot.ball) {
      try {
        await this.balls.create(matchId);
      } catch (error: unknown) {
        if (!(error instanceof ApplicationError) || error.code !== ApplicationErrorCode.CONFLICT) throw error;
      }
      snapshot = await this.tracking.snapshot(matchId);
    }
    if (snapshot.state.trim().toUpperCase() !== 'ACTIVE') {
      throw ApplicationErrors.invalidInput('Positions can only be recorded for an active match');
    }
    if (!snapshot.ball?.isActive) {
      throw ApplicationErrors.invalidInput('Ball is not active in this match');
    }
    return snapshot;
  }
}
