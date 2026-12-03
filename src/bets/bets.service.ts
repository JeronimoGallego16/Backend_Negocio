import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Fan } from '../fans/entities/fan.entity';
import { FanPaymentMethod, FanPaymentMethodStatus } from '../fan-payment-methods/entities/fan-payment-method.entity';
import { Match, MatchState } from '../matches/entities/match.entity';
import { BetResponseDto } from './dto/bet-response.dto';
import { CancelBetDto } from './dto/cancel-bet.dto';
import { CreateBetDto } from './dto/create-bet.dto';
import { SettleBetDto } from './dto/settle-bet.dto';
import { Bet, BetStatus } from './entities/bet.entity';
import { BetMapper } from './mappers/bet.mapper';

/**
 * Business logic for managing bets and their settlement lifecycle.
 */
@Injectable()
export class BetsService {
  /**
   * Creates the bets service.
   *
   * @param betRepository - Repository used for bet persistence.
   * @param fanRepository - Repository used to validate fans.
   * @param matchRepository - Repository used to validate matches.
   * @param fanPaymentMethodRepository - Repository used to validate fan payment methods.
   * @param betMapper - Mapper for bet entities and DTOs.
   */
  constructor(
    @InjectRepository(Bet)
    private readonly betRepository: Repository<Bet>,
    @InjectRepository(Fan)
    private readonly fanRepository: Repository<Fan>,
    @InjectRepository(Match)
    private readonly matchRepository: Repository<Match>,
    @InjectRepository(FanPaymentMethod)
    private readonly fanPaymentMethodRepository: Repository<FanPaymentMethod>,
    private readonly betMapper: BetMapper,
  ) {}

  /**
   * Creates a pending bet for the authenticated fan.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param dto - Data required to create the bet.
   * @returns The created bet.
   */
  async create(fanUserId: number, dto: CreateBetDto): Promise<BetResponseDto> {
    const fan = await this.findActiveFan(fanUserId);
    const match = await this.findMatch(dto.matchId);
    this.assertMatchAcceptsBets(match);
    const fanPaymentMethod = await this.findOwnedActivePaymentMethod(fanUserId, dto.fanPaymentMethodId);
    this.validateSelection(match, dto.selection);
    const odds = this.generateSystemOdds();
    const entity = this.betMapper.toEntity(dto, fan, match, fanPaymentMethod, odds);
    const saved = await this.betRepository.save(entity);
    return this.betMapper.toResponseDto(saved);
  }

  /**
   * Retrieves bets, optionally filtered by authenticated fan or match.
   *
   * @param fanUserId - Optional fan filter.
   * @param matchId - Optional match filter.
   * @returns Matching bets.
   */
  async findAll(fanUserId?: number, matchId?: number): Promise<BetResponseDto[]> {
    const bets = await this.betRepository.find({
      where: {
        ...(fanUserId !== undefined ? { fanId: String(fanUserId) } : {}),
        ...(matchId !== undefined ? { matchId } : {}),
      },
      order: { betId: 'ASC' },
    });
    return this.betMapper.toResponseDtoList(bets);
  }

  /**
   * Retrieves a bet by its identifier.
   *
   * @param id - Bet identifier.
   * @returns The matching bet.
   */
  async findOne(id: number): Promise<BetResponseDto> {
    return this.betMapper.toResponseDto(await this.findBet(id));
  }

  /**
   * Settles a pending bet using the official match result.
   *
   * @param id - Bet identifier.
   * @param dto - Settlement data.
   * @returns The settled bet.
   */
  async settle(id: number, dto: SettleBetDto): Promise<BetResponseDto> {
    const bet = await this.findBet(id);
    this.ensurePending(bet, 'Only pending bets can be settled');
    if (bet.settledAt) throw ApplicationErrors.conflict('A bet cannot be settled more than once');
    const match = await this.findMatch(bet.matchId);
    if (match.state !== MatchState.FINISHED || !match.resultRegistered) {
      throw ApplicationErrors.conflict('The bet can only be settled when the match is finished and has an official result');
    }
    const resolvedStatus = this.resolveStatusByMatchResult(bet, match, dto.status);
    bet.status = resolvedStatus;
    bet.payoutAmount = this.calculatePayout(bet, resolvedStatus);
    bet.settledAt = dto.settledAt ? new Date(dto.settledAt) : new Date();
    return this.betMapper.toResponseDto(await this.betRepository.save(bet));
  }

  /**
   * Cancels a pending bet before the match starts.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param id - Bet identifier.
   * @param dto - Cancellation data.
   * @returns The cancelled bet.
   */
  async cancel(fanUserId: number, id: number, dto: CancelBetDto): Promise<BetResponseDto> {
    const bet = await this.findBet(id);
    if (bet.fanId !== String(fanUserId)) {
      throw ApplicationErrors.notFound(`Bet with id ${id} not found`);
    }
    this.ensurePending(bet, 'Only pending bets can be cancelled');
    const match = await this.findMatch(bet.matchId);
    if (match.state !== MatchState.PROGRAMMED) {
      throw ApplicationErrors.conflict('A bet can only be cancelled before the match starts');
    }
    bet.status = BetStatus.CANCELLED;
    bet.settledAt = dto.cancelledAt ? new Date(dto.cancelledAt) : new Date();
    bet.payoutAmount = '0.00';
    return this.betMapper.toResponseDto(await this.betRepository.save(bet));
  }

  /**
   * Voids pending bets for an inactive match.
   *
   * @param matchId - Match identifier.
   * @returns The number of voided bets.
   */
  async voidPendingBetsByMatch(matchId: number): Promise<number> {
    const pendingBets = await this.betRepository.find({ where: { matchId, status: BetStatus.PENDING } });
    if (pendingBets.length === 0) return 0;
    const settledAt = new Date();
    for (const bet of pendingBets) {
      bet.status = BetStatus.VOIDED;
      bet.payoutAmount = bet.stake;
      bet.settledAt = settledAt;
    }
    await this.betRepository.save(pendingBets);
    return pendingBets.length;
  }

  /**
   * Retrieves a bet entity by identifier.
   *
   * @param id - Bet identifier.
   * @returns The bet entity.
   */
  private async findBet(id: number): Promise<Bet> {
    const bet = await this.betRepository.findOne({ where: { betId: id } });
    if (!bet) throw ApplicationErrors.notFound(`Bet with id ${id} not found`);
    return bet;
  }

  /**
   * Finds and validates an active fan.
   *
   * @param fanUserId - Fan identifier.
   * @returns The active fan.
   */
  private async findActiveFan(fanUserId: number): Promise<Fan> {
    const fan = await this.fanRepository.findOne({ where: { userId: String(fanUserId) } });
    if (!fan) throw ApplicationErrors.notFound('Fan not found for authenticated user');
    if (!fan.isActive) throw ApplicationErrors.conflict('Fan account is inactive');
    return fan;
  }

  /**
   * Finds a match by identifier.
   *
   * @param matchId - Match identifier.
   * @returns The match entity.
   */
  private async findMatch(matchId: number): Promise<Match> {
    const match = await this.matchRepository.findOne({
      where: { matchId },
      relations: { homeTeam: true, awayTeam: true },
    });
    if (!match) throw ApplicationErrors.notFound(`Match with id ${matchId} not found`);
    return match;
  }

  /**
   * Finds an active fan payment method owned by the authenticated fan.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param fanPaymentMethodId - Fan payment method identifier.
   * @returns The owned active fan payment method.
   */
  private async findOwnedActivePaymentMethod(fanUserId: number, fanPaymentMethodId: number): Promise<FanPaymentMethod> {
    const entity = await this.fanPaymentMethodRepository.findOne({
      where: { fanPaymentMethodId, fanId: String(fanUserId) },
    });
    if (!entity) {
      throw ApplicationErrors.notFound(`Fan payment method with id ${fanPaymentMethodId} not found for authenticated fan`);
    }
    if (entity.status !== FanPaymentMethodStatus.ACTIVE) {
      throw ApplicationErrors.conflict('The selected fan payment method is not active');
    }
    return entity;
  }

  /**
   * Validates that a match can receive new bets.
   *
   * @param match - Match to validate.
   */
  private assertMatchAcceptsBets(match: Match): void {
    if (match.state !== MatchState.PROGRAMMED) {
      throw ApplicationErrors.conflict('Bets can only be placed on programmed matches');
    }
  }

  /**
   * Validates the selected bet outcome against match teams.
   *
   * @param match - Match where the bet is placed.
   * @param selection - Selected outcome.
   */
  private validateSelection(match: Match, selection: string): void {
    const normalized = selection.trim().toUpperCase();
    const allowed = new Set(['HOME', 'AWAY', 'DRAW']);
    if (!allowed.has(normalized)) {
      throw ApplicationErrors.invalidInput('selection must be HOME, AWAY or DRAW');
    }
    if (!match.homeTeam || !match.awayTeam) {
      throw ApplicationErrors.conflict('The match must have both teams assigned before receiving bets');
    }
  }

  /**
   * Generates system odds for a simulated bet placement.
   *
   * @returns Generated odds.
   */
  private generateSystemOdds(): number {
    const min = 1.2;
    const max = 3.5;
    return Number((Math.random() * (max - min) + min).toFixed(3));
  }

  /**
   * Ensures a bet is pending before a state transition.
   *
   * @param bet - Bet to validate.
   * @param message - Error message for invalid state.
   */
  private ensurePending(bet: Bet, message: string): void {
    if (bet.status !== BetStatus.PENDING) throw ApplicationErrors.conflict(message);
  }

  /**
   * Resolves the final bet status according to the official match result.
   *
   * @param bet - Bet to settle.
   * @param match - Finished match.
   * @param requestedStatus - Requested settlement status.
   * @returns The resolved status.
   */
  private resolveStatusByMatchResult(
    bet: Bet,
    match: Match,
    requestedStatus: BetStatus.WON | BetStatus.LOST | BetStatus.VOIDED,
  ): BetStatus.WON | BetStatus.LOST | BetStatus.VOIDED {
    if (match.state === MatchState.INACTIVE) return BetStatus.VOIDED;
    const homeScore = match.homeScore;
    const awayScore = match.awayScore;
    if (homeScore == null || awayScore == null) {
      throw ApplicationErrors.conflict('The match does not have an official score');
    }
    let result: 'HOME' | 'AWAY' | 'DRAW';
    if (homeScore > awayScore) result = 'HOME';
    else if (awayScore > homeScore) result = 'AWAY';
    else result = 'DRAW';

    const won = bet.selection.trim().toUpperCase() === result;
    const resolved = won ? BetStatus.WON : BetStatus.LOST;
    if (requestedStatus !== BetStatus.VOIDED && requestedStatus !== resolved) {
      throw ApplicationErrors.conflict('The requested settlement status does not match the official result');
    }
    return requestedStatus === BetStatus.VOIDED ? BetStatus.VOIDED : resolved;
  }

  /**
   * Calculates payout amount according to the final bet status.
   *
   * @param bet - Bet being settled.
   * @param status - Final settlement status.
   * @returns The payout amount formatted as decimal string.
   */
  private calculatePayout(bet: Bet, status: BetStatus.WON | BetStatus.LOST | BetStatus.VOIDED): string {
    const stake = Number(bet.stake);
    const odds = Number(bet.odds);
    if (status === BetStatus.WON) return (stake * odds).toFixed(2);
    if (status === BetStatus.VOIDED) return stake.toFixed(2);
    return '0.00';
  }
}
