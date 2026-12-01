import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Match } from '../matches/entities/match.entity';
import { Ball } from './entities/ball.entity';
import { BallsController } from './balls.controller';
import { BallsService } from './balls.service';

@Module({
  imports: [TypeOrmModule.forFeature([Ball, Match])],
  controllers: [BallsController],
  providers: [BallsService],
  exports: [BallsService],
})
export class BallsModule {}
