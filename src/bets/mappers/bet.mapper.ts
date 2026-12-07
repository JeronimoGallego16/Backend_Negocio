import { Injectable } from '@nestjs/common';
import { BetResponseDto } from '../dto/bet-response.dto';
import { CreateBetDto } from '../dto/create-bet.dto';
import { Bet, BetStatus } from '../entities/bet.entity';
import { Fan } from '../../fans/entities/fan.entity';
import { FanPaymentMethod } from '../../fan-payment-methods/entities/fan-payment-method.entity';
import { Match } from '../../matches/entities/match.entity';

/**
 * Maps bet request data to entities and entities to responses.
 */
@Injectable()
export class BetMapper {
  /**
   * Creates a bet entity from request data and resolved relations.
   *
   * @param dto - Bet data supplied by the caller.
   * @param fan - Authenticated fan placing the bet.
   * @param match - Match where the bet is placed.
   * @param fanPaymentMethod - Fan-owned payment method used for the bet.
   * @param odds - System-generated odds captured at placement time.
   * @returns The populated pending bet entity.
   */
  toEntity(
    dto: CreateBetDto,
    fan: Fan,
    match: Match,
    fanPaymentMethod: FanPaymentMethod,
    odds: number,
  ): Bet {
    return Object.assign(new Bet(), {
      fan,
      fanId: fan.userId,
      match,
      matchId: match.matchId,
      fanPaymentMethod,
      fanPaymentMethodId: fanPaymentMethod.fanPaymentMethodId,
      stake: this.toMoney(dto.stake),
      odds: this.toOdds(odds),
      selection: dto.selection.trim(),
      placedAt: new Date(),
      status: BetStatus.PENDING,
      payoutAmount: '0.00',
      settledAt: null,
    });
  }

  /**
   * Converts a bet entity to its response representation.
   *
   * @param entity - Bet to convert.
   * @returns The bet response DTO.
   */
  toResponseDto(entity: Bet): BetResponseDto {
    return {
      betId: entity.betId,
      fanId: entity.fanId,
      matchId: entity.matchId,
      fanPaymentMethodId: entity.fanPaymentMethodId,
      stake: entity.stake,
      placedAt: entity.placedAt,
      odds: entity.odds,
      selection: entity.selection,
      status: entity.status,
      payoutAmount: entity.payoutAmount,
      settledAt: entity.settledAt ?? null,
    };
  }

  /**
   * Converts bet entities to response DTOs.
   *
   * @param entities - Bets to convert.
   * @returns The corresponding response DTOs.
   */
  toResponseDtoList(entities: Bet[]): BetResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }

  /**
   * Formats a monetary amount for decimal database storage.
   *
   * @param value - Numeric monetary amount.
   * @returns A string with two decimal places.
   */
  toMoney(value: number): string {
    return value.toFixed(2);
  }

  /**
   * Formats a betting odd for decimal database storage.
   *
   * @param value - Numeric odd value.
   * @returns A string with three decimal places.
   */
  private toOdds(value: number): string {
    return value.toFixed(3);
  }
}
