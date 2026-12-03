import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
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
   * @param betMapper - Mapper for bet entities and DTOs.
   */
  constructor(
    @InjectRepository(Bet)
    private readonly betRepository: Repository<Bet>,
    private readonly betMapper: BetMapper,
  ) {}

  /**
   * Creates a pending bet after validating the input data.
   *
   * @param dto - Data required to create the bet.
   * @returns The created bet.
   * @throws ApplicationError When bet data is invalid.
   */
  async create(dto: CreateBetDto): Promise<BetResponseDto> {
    this.validateCreateDto(dto);
    const entity = this.betMapper.toEntity(dto);
    const saved = await this.betRepository.save(entity);
    return this.betMapper.toResponseDto(saved);
  }

  /**
   * Retrieves all registered bets.
   *
   * @returns All bets.
   */
  async findAll(): Promise<BetResponseDto[]> {
    const bets = await this.betRepository.find({ order: { betId: 'ASC' } });
    return this.betMapper.toResponseDtoList(bets);
  }

  /**
   * Retrieves a bet by its identifier.
   *
   * @param id - Bet identifier.
   * @returns The matching bet.
   * @throws ApplicationError When the bet does not exist.
   */
  async findOne(id: number): Promise<BetResponseDto> {
    const bet = await this.findBet(id);
    return this.betMapper.toResponseDto(bet);
  }

  /**
   * Settles a pending bet and calculates its payout amount.
   *
   * @param id - Bet identifier.
   * @param dto - Settlement data including the final status.
   * @returns The settled bet.
   * @throws ApplicationError When the bet cannot be settled.
   */
  async settle(id: number, dto: SettleBetDto): Promise<BetResponseDto> {
    const bet = await this.findBet(id);
    this.ensurePending(bet, 'Only pending bets can be settled');
    if (bet.settledAt) {
      throw ApplicationErrors.conflict('A bet cannot be settled more than once');
    }

    bet.status = dto.status;
    bet.payoutAmount = this.calculatePayout(bet, dto.status);
    bet.settledAt = dto.settledAt ? new Date(dto.settledAt) : new Date();
    const saved = await this.betRepository.save(bet);
    return this.betMapper.toResponseDto(saved);
  }

  /**
   * Cancels a pending bet when cancellation is allowed.
   *
   * @param id - Bet identifier.
   * @param dto - Cancellation data.
   * @returns The cancelled bet.
   * @throws ApplicationError When the bet cannot be cancelled.
   */
  async cancel(id: number, dto: CancelBetDto): Promise<BetResponseDto> {
    const bet = await this.findBet(id);
    this.ensurePending(bet, 'Only pending bets can be cancelled');
    bet.status = BetStatus.CANCELLED;
    bet.settledAt = dto.cancelledAt ? new Date(dto.cancelledAt) : new Date();
    bet.payoutAmount = '0.00';
    const saved = await this.betRepository.save(bet);
    return this.betMapper.toResponseDto(saved);
  }

  /**
   * Retrieves a bet entity by its identifier.
   *
   * @param id - Bet identifier.
   * @returns The matching bet entity.
   * @throws ApplicationError When the bet does not exist.
   */
  private async findBet(id: number): Promise<Bet> {
    const bet = await this.betRepository.findOne({ where: { betId: id } });
    if (!bet) {
      throw ApplicationErrors.notFound(`Bet with id ${id} not found`);
    }
    return bet;
  }

  /**
   * Validates required and business rules for bet creation.
   *
   * @param dto - Bet creation data.
   * @throws ApplicationError When input is invalid.
   */
  private validateCreateDto(dto: CreateBetDto): void {
    if (!dto.selection?.trim()) {
      throw ApplicationErrors.invalidInput('selection is required');
    }
    if (dto.stake === undefined || dto.stake <= 0) {
      throw ApplicationErrors.invalidInput('stake must be greater than zero');
    }
    if (dto.odds === undefined || dto.odds <= 1) {
      throw ApplicationErrors.invalidInput('odds must be greater than one');
    }
  }

  /**
   * Ensures a bet is in pending status before a transition.
   *
   * @param bet - Bet to validate.
   * @param message - Error message when the bet is not pending.
   * @throws ApplicationError When the bet is not pending.
   */
  private ensurePending(bet: Bet, message: string): void {
    if (bet.status !== BetStatus.PENDING) {
      throw ApplicationErrors.conflict(message);
    }
  }

  /**
   * Calculates payout amount according to the final bet status.
   *
   * @param bet - Bet being settled.
   * @param status - Final settlement status.
   * @returns The payout amount formatted as decimal string.
   */
  private calculatePayout(
    bet: Bet,
    status: BetStatus.WON | BetStatus.LOST | BetStatus.VOIDED,
  ): string {
    const stake = Number(bet.stake);
    const odds = Number(bet.odds);
    if (status === BetStatus.WON) {
      return (stake * odds).toFixed(2);
    }
    if (status === BetStatus.VOIDED) {
      return stake.toFixed(2);
    }
    return '0.00';
  }
}
