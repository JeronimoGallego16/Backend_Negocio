import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ball } from '../balls/entities/ball.entity';
import { ApplicationErrors } from '../common/errors/application-error';
import { MatchesService } from '../matches/matches.service';
import { PlayerTeamsService } from '../player-teams/player-teams.service';
import { CreateSpatialPositionDto } from './dto/create-spatial-position.dto';
import { SpatialPosition } from './entities/spatial-position.entity';
import { PositionFilterDto } from './dto/position-filter.dto';

@Injectable()
export class SpatialPositionsService {
  constructor(
    @InjectRepository(SpatialPosition)
    private readonly positions: Repository<SpatialPosition>,
    @InjectRepository(Ball) private readonly balls: Repository<Ball>,
    private readonly matches: MatchesService,
    private readonly playerTeams: PlayerTeamsService,
  ) {}

  async create(dto: CreateSpatialPositionDto): Promise<SpatialPosition> {
    const playerId = dto.playerId ?? null;
    const ballId = dto.ballId ?? null;
    if (
      !Number.isInteger(dto.matchId) ||
      dto.matchId < 1 ||
      (playerId === null) === (ballId === null) ||
      (playerId !== null && (!Number.isInteger(playerId) || playerId < 1)) ||
      (ballId !== null && (!Number.isInteger(ballId) || ballId < 1)) ||
      !Number.isFinite(dto.x) ||
      dto.x < 0 ||
      dto.x > 100 ||
      !Number.isFinite(dto.y) ||
      dto.y < 0 ||
      dto.y > 100
    ) {
      throw ApplicationErrors.invalidInput(
        'Invalid position, coordinates, or tracked entity',
      );
    }

    const match = await this.matches.findOne(dto.matchId);
    if (ballId !== null) {
      const ball = await this.balls.findOneBy({
        ballId,
        matchId: dto.matchId,
        isActive: true,
      });
      if (!ball)
        throw ApplicationErrors.invalidInput(
          'Ball is not active in this match',
        );
    } else if (playerId !== null) {
      const teams = [match.homeTeamId, match.awayTeamId].filter(
        (id): id is number => id !== null,
      );
      const today = new Date().toISOString().slice(0, 10);
      const memberships = await Promise.all(
        teams.map((teamId) =>
          this.playerTeams.belongsToTeam(playerId, teamId, today),
        ),
      );
      if (!memberships.some(Boolean)) {
        throw ApplicationErrors.invalidInput(
          'Player does not currently belong to a match team',
        );
      }
    }

    return this.positions.save({
      matchId: dto.matchId,
      playerId,
      ballId,
      x: dto.x,
      y: dto.y,
    });
  }

  async findByMatch(
    matchId: number,
    filter: PositionFilterDto,
  ): Promise<SpatialPosition[]> {
    if (filter.playerId !== undefined && filter.ballId !== undefined) {
      throw ApplicationErrors.invalidInput(
        'Choose playerId or ballId, not both',
      );
    }
    await this.matches.findOne(matchId);
    return this.positions.find({
      where: { matchId, ...filter },
      order: { recordedAt: 'DESC', positionId: 'DESC' },
    });
  }

  async findLatest(
    matchId: number,
    filter: PositionFilterDto,
  ): Promise<SpatialPosition> {
    if ((filter.playerId === undefined) === (filter.ballId === undefined)) {
      throw ApplicationErrors.invalidInput(
        'Exactly one of playerId or ballId is required',
      );
    }
    await this.matches.findOne(matchId);
    const position = await this.positions.findOne({
      where: { matchId, ...filter },
      order: { recordedAt: 'DESC', positionId: 'DESC' },
    });
    if (!position) throw ApplicationErrors.notFound('Position not found');
    return position;
  }
}
