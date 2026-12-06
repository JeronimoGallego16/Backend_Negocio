import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { TrackingService } from './tracking.service';

@Controller('matches/:matchId/tracking')
export class TrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Get()
  snapshot(@Param('matchId', ParseIntPipe) matchId: number) {
    return this.tracking.snapshot(matchId);
  }
}
