import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ball } from '../balls/entities/ball.entity';
import { ApplicationErrors } from '../common/errors/application-error';
import { MatchesService } from '../matches/matches.service';
import { Match } from '../matches/entities/match.entity';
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
    return this.withActiveMatch(dto.matchId, async (positions) =>
      positions.save(await this.validatePosition(dto)),
    );
  }

  async createBatch(dtos: CreateSpatialPositionDto[]): Promise<SpatialPosition[]> {
    if (!Array.isArray(dtos) || dtos.length === 0 || dtos.length > 200 ||
        dtos.some((dto) => dto.matchId !== dtos[0].matchId)) {
      throw ApplicationErrors.invalidInput('A batch must contain positions for one match');
    }
    const targets = new Set(dtos.map((dto) =>
      dto.playerId != null ? `player:${dto.playerId}` : `ball:${dto.ballId}`,
    ));
    if (targets.size !== dtos.length) {
      throw ApplicationErrors.invalidInput('A batch cannot contain duplicate tracked entities');
    }
    return this.withActiveMatch(dtos[0].matchId, async (positions) => {
      const validated = await Promise.all(dtos.map((dto) => this.validatePosition(dto)));
      return positions.save(validated);
    });
  }

  private async withActiveMatch<T>(
    matchId: number,
    save: (positions: Repository<SpatialPosition>) => Promise<T>,
  ): Promise<T> {
    if (!Number.isInteger(matchId) || matchId < 1) {
      throw ApplicationErrors.invalidInput('Invalid position, coordinates, or tracked entity');
    }
    return this.positions.manager.transaction(async (manager) => {
      const match = await manager.findOne(Match, {
        where: { matchId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!match) throw ApplicationErrors.notFound(`Match with id ${matchId} not found`);
      if (match.state.trim().toUpperCase() !== 'ACTIVE') {
        throw ApplicationErrors.invalidInput('Positions can only be recorded for an active match');
      }
      return save(manager.getRepository(SpatialPosition));
    });
  }

  private async validatePosition(dto: CreateSpatialPositionDto): Promise<Partial<SpatialPosition>> {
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
    if (match.state.trim().toUpperCase() !== 'ACTIVE') {
      throw ApplicationErrors.invalidInput('Positions can only be recorded for an active match');
    }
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

    return {
      matchId: dto.matchId,
      playerId,
      ballId,
      x: dto.x,
      y: dto.y,
    };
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
