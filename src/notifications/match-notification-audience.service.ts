import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FanTeam } from '../fan-teams/entities/fan-team.entity';
import { Match, MatchState } from '../matches/entities/match.entity';
import { Purchase, PurchaseStatus } from '../purchases/entities/purchase.entity';
import { MatchNotificationEventType, NotificationAudienceResponseDto } from './dto/match-notification.dto';

interface MatchAudienceContext {
  matchId: number;
  homeTeamId: number | null;
  awayTeamId: number | null;
}

/**
 * Resolves notification audiences for match-domain events.
 */
@Injectable()
export class MatchNotificationAudienceService {
  /**
   * Creates the match notification audience service.
   *
   * @param purchaseRepository - Repository used to query paid purchases.
   * @param fanTeamRepository - Repository used to query fan-team associations.
   * @param matchRepository - Repository used to query matches.
   */
  constructor(
    @InjectRepository(Purchase)
    private readonly purchaseRepository: Repository<Purchase>,
    @InjectRepository(FanTeam)
    private readonly fanTeamRepository: Repository<FanTeam>,
    @InjectRepository(Match)
    private readonly matchRepository: Repository<Match>,
  ) {}

  /**
   * Resolves the audience for a match-created event.
   *
   * @param matchId - Match identifier.
   * @returns Audience response with distinct recipient user identifiers.
   */
  async getMatchCreatedAudience(matchId: number): Promise<NotificationAudienceResponseDto> {
    const match = await this.getMatchContext(matchId);
    const teamIds = this.getTeamIds(match);
    const [historicalBuyerIds, followerIds] = await Promise.all([
      this.findDistinctPaidFanUserIdsByPreviousFinishedTeamMatches(teamIds, matchId),
      this.findFanUserIdsByTeams(teamIds),
    ]);

    return {
      eventType: MatchNotificationEventType.MATCH_CREATED,
      matchId,
      recipientUserIds: this.uniqueIds([...historicalBuyerIds, ...followerIds]),
    };
  }

  /**
   * Resolves the audience for match ticket-holder events.
   *
   * @param matchId - Match identifier.
   * @returns Audience response with distinct recipient user identifiers.
   */
  async getMatchTicketHoldersAudience(matchId: number): Promise<NotificationAudienceResponseDto> {
    await this.getMatchContext(matchId);
    const recipientUserIds = await this.findDistinctPaidFanUserIdsByMatch(matchId);
    return {
      eventType: MatchNotificationEventType.MATCH_TICKET_HOLDERS,
      matchId,
      recipientUserIds,
    };
  }

  /**
   * Finds distinct fan user identifiers with paid purchases for a match.
   *
   * @param matchId - Match identifier.
   * @returns Distinct fan user identifiers.
   */
  async findDistinctPaidFanUserIdsByMatch(matchId: number): Promise<number[]> {
    const rows = await this.purchaseRepository
      .createQueryBuilder('purchase')
      .select('DISTINCT purchase.fanUserId', 'userId')
      .where('purchase.matchId = :matchId', { matchId })
      .andWhere('purchase.status = :status', { status: PurchaseStatus.PAID })
      .getRawMany<{ userId: string }>();
    return this.uniqueIds(rows.map((row) => Number(row.userId)));
  }

  /**
   * Finds distinct fan user identifiers with paid purchases for previous finished matches of teams.
   *
   * @param teamIds - Team identifiers.
   * @param excludeMatchId - Match identifier to exclude.
   * @returns Distinct fan user identifiers.
   */
  async findDistinctPaidFanUserIdsByPreviousFinishedTeamMatches(
    teamIds: number[],
    excludeMatchId: number,
  ): Promise<number[]> {
    const uniqueTeamIds = this.uniqueIds(teamIds);
    if (uniqueTeamIds.length === 0) {
      return [];
    }

    const sinceDate = this.getHistorySinceDate();
    const rows = await this.purchaseRepository
      .createQueryBuilder('purchase')
      .innerJoin(Match, 'match', 'match.matchId = purchase.matchId')
      .select('DISTINCT purchase.fanUserId', 'userId')
      .where('purchase.status = :status', { status: PurchaseStatus.PAID })
      .andWhere('purchase.paidAt IS NOT NULL')
      .andWhere('purchase.paidAt >= :sinceDate', { sinceDate })
      .andWhere('purchase.matchId <> :excludeMatchId', { excludeMatchId })
      .andWhere('match.state = :matchState', { matchState: MatchState.FINISHED })
      .andWhere(
        '(match.home_team_id IN (:...teamIds) OR match.away_team_id IN (:...teamIds))',
        { teamIds: uniqueTeamIds },
      )
      .getRawMany<{ userId: string }>();

    return this.uniqueIds(rows.map((row) => Number(row.userId)));
  }

  /**
   * Finds distinct fan user identifiers associated with teams.
   *
   * @param teamIds - Team identifiers.
   * @returns Distinct fan user identifiers.
   */
  async findFanUserIdsByTeams(teamIds: number[]): Promise<number[]> {
    const uniqueTeamIds = this.uniqueIds(teamIds);
    if (uniqueTeamIds.length === 0) {
      return [];
    }

    const rows = await this.fanTeamRepository
      .createQueryBuilder('fanTeam')
      .innerJoin('fanTeam.team', 'team')
      .innerJoin('fanTeam.fan', 'fan')
      .select('DISTINCT fan.userId', 'userId')
      .where('team.teamId IN (:...teamIds)', { teamIds: uniqueTeamIds })
      .getRawMany<{ userId: string }>();

    return this.uniqueIds(rows.map((row) => Number(row.userId)));
  }

  private async getMatchContext(matchId: number): Promise<MatchAudienceContext> {
    const match = await this.matchRepository.findOne({
      where: { matchId },
      relations: { homeTeam: true, awayTeam: true },
    });
    if (!match) {
      return { matchId, homeTeamId: null, awayTeamId: null };
    }
    return {
      matchId: match.matchId,
      homeTeamId: match.homeTeam?.teamId ?? null,
      awayTeamId: match.awayTeam?.teamId ?? null,
    };
  }

  private getTeamIds(match: MatchAudienceContext): number[] {
    return this.uniqueIds([match.homeTeamId ?? 0, match.awayTeamId ?? 0].filter((id) => id > 0));
  }

  private getHistorySinceDate(): Date {
    const configured = Number(process.env.MATCH_NOTIFICATION_HISTORY_DAYS ?? '180');
    const days = Number.isFinite(configured) && configured > 0 ? configured : 180;
    const sinceDate = new Date();
    sinceDate.setUTCDate(sinceDate.getUTCDate() - days);
    return sinceDate;
  }

  private uniqueIds(ids: number[]): number[] {
    return [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))];
  }
}
