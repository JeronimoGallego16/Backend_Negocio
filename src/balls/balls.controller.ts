import { Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { Ball } from './entities/ball.entity';
import { BallsService } from './balls.service';

@Controller('matches/:matchId/ball')
export class BallsController {
  constructor(private readonly balls: BallsService) {}

  @Post()
  create(@Param('matchId', ParseIntPipe) matchId: number): Promise<Ball> {
    return this.balls.create(matchId);
  }

  @Get()
  findByMatch(@Param('matchId', ParseIntPipe) matchId: number): Promise<Ball> {
    return this.balls.findByMatch(matchId);
  }
}
