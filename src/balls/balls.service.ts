import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Match } from '../matches/entities/match.entity';
import { Ball } from './entities/ball.entity';

@Injectable()
export class BallsService {
  constructor(
    @InjectRepository(Ball) private readonly balls: Repository<Ball>,
    @InjectRepository(Match) private readonly matches: Repository<Match>,
  ) {}

  async create(matchId: number): Promise<Ball> {
    if (!(await this.matches.existsBy({ matchId }))) {
      throw ApplicationErrors.notFound(`Match with id ${matchId} not found`);
    }
    try {
      await this.balls.insert({ matchId, isActive: true });
    } catch (error: unknown) {
      if (ApplicationErrors.isDuplicateKeyViolation(error)) {
        throw ApplicationErrors.conflict(
          'A ball already exists for this match',
        );
      }
      throw error;
    }
    return this.findByMatch(matchId);
  }

  async findByMatch(matchId: number): Promise<Ball> {
    const ball = await this.balls.findOneBy({ matchId });
    if (!ball)
      throw ApplicationErrors.notFound(`Ball for match ${matchId} not found`);
    return ball;
  }
}
