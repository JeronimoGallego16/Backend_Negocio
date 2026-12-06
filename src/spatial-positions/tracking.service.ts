import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ball } from '../balls/entities/ball.entity';
import { ApplicationErrors } from '../common/errors/application-error';
import { MatchesService } from '../matches/matches.service';
import { Phase } from '../phases/entities/phase.entity';
import { PlayerTeamsService } from '../player-teams/player-teams.service';
import { Team } from '../teams/entities/team.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { SpatialPosition } from './entities/spatial-position.entity';

@Injectable()
export class TrackingService {
  constructor(
    private readonly matches: MatchesService,
    private readonly playerTeams: PlayerTeamsService,
    @InjectRepository(Phase) private readonly phases: Repository<Phase>,
    @InjectRepository(Tournament) private readonly tournaments: Repository<Tournament>,
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(Ball) private readonly balls: Repository<Ball>,
    @InjectRepository(SpatialPosition)
    private readonly positions: Repository<SpatialPosition>,
  ) {}

  async snapshot(matchId: number) {
    const match = await this.matches.findOne(matchId);
    if (!match.phaseId || !match.homeTeamId || !match.awayTeamId) {
      throw ApplicationErrors.invalidInput(
        'Configure the match phase and both teams before viewing tracking',
      );
    }
    const phase = await this.phases.findOneBy({ phaseId: match.phaseId });
    const tournament = phase && await this.tournaments.findOne({
      where: { tournamentId: phase.tournamentId },
      relations: { sport: true },
    });
    if (!tournament?.sport) {
      throw ApplicationErrors.invalidInput(
        'Configure the match phase and sport before viewing tracking',
      );
    }

    const teamIds = [match.homeTeamId, match.awayTeamId];
    const [teams, memberships, ball] = await Promise.all([
      Promise.all(teamIds.map((teamId) => this.teams.findOneBy({ teamId }))),
      Promise.all(teamIds.map((teamId) => this.playerTeams.findByTeam(teamId, true))),
      this.balls.findOneBy({ matchId }),
    ]);
    if (!teams[0] || !teams[1]) {
      throw ApplicationErrors.invalidInput('Configure both match teams before viewing tracking');
    }
    const players = memberships.flat().map(({ playerId, playerName, teamId }) => ({
      playerId, name: playerName, teamId,
    }));
    const latest = await Promise.all([
      ...players.map(({ playerId }) => this.positions.findOne({
        where: { matchId, playerId },
        order: { recordedAt: 'DESC', positionId: 'DESC' },
      })),
      ...(ball ? [this.positions.findOne({
        where: { matchId, ballId: ball.ballId },
        order: { recordedAt: 'DESC', positionId: 'DESC' },
      })] : []),
    ]);
    return {
      matchId,
      state: match.state,
      sport: { sportId: tournament.sport.sportId, name: tournament.sport.name },
      teams: [
        { teamId: teams[0].teamId, name: teams[0].name },
        { teamId: teams[1].teamId, name: teams[1].name },
      ],
      players,
      ball: ball ? { ballId: ball.ballId, isActive: ball.isActive } : null,
      positions: latest.filter((position): position is SpatialPosition => position !== null),
    };
  }
}
