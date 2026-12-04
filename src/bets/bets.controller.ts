import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/guards/security.guard';
import { BetResponseDto } from './dto/bet-response.dto';
import { CancelBetDto } from './dto/cancel-bet.dto';
import { CreateBetDto } from './dto/create-bet.dto';
import { SettleBetDto } from './dto/settle-bet.dto';
import { BetsService } from './bets.service';

/**
 * HTTP endpoints for managing bets.
 */
@Controller()
export class BetsController {
  /**
   * Creates the bets controller.
   *
   * @param betsService - Service handling bet business logic.
   */
  constructor(private readonly betsService: BetsService) {}

  /**
   * Creates a bet for the authenticated fan.
   *
   * @param request - Authenticated request.
   * @param dto - Bet creation data.
   * @returns The created bet.
   */
  @Post('bets')
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateBetDto): Promise<BetResponseDto> {
    return this.betsService.create(request.authenticatedUserId, dto);
  }

  /**
   * Lists bets for the authenticated fan.
   *
   * @param request - Authenticated request.
   * @returns Fan bets.
   */
  @Get('fans/me/bets')
  findMine(@Req() request: AuthenticatedRequest): Promise<BetResponseDto[]> {
    return this.betsService.findAll(request.authenticatedUserId);
  }

  /**
   * Lists bets for a match.
   *
   * @param matchId - Match identifier.
   * @returns Match bets.
   */
  @Get('matches/:matchId/bets')
  findByMatch(@Param('matchId', ParseIntPipe) matchId: number): Promise<BetResponseDto[]> {
    return this.betsService.findAll(undefined, matchId);
  }

  /**
   * Settles all pending bets for a match using the official match result.
   *
   * @param matchId - Match identifier.
   * @returns A summary of the bulk settlement operation.
   */
  @Patch('matches/:matchId/bets/settle')
  settleByMatch(@Param('matchId', ParseIntPipe) matchId: number): Promise<{
    matchId: number;
    settledCount: number;
    voidedCount: number;
    bets: BetResponseDto[];
  }> {
    return this.betsService.settleByMatch(matchId);
  }

  /**
   * Lists bets with optional filters.
   *
   * @param matchId - Optional match filter.
   * @returns Bets.
   */
  @Get('bets')
  findAll(@Query('matchId') matchId?: string): Promise<BetResponseDto[]> {
    const parsedMatchId = matchId ? Number(matchId) : undefined;
    return this.betsService.findAll(undefined, Number.isFinite(parsedMatchId) ? parsedMatchId : undefined);
  }

  /**
   * Retrieves a bet by identifier.
   *
   * @param id - Bet identifier.
   * @returns The matching bet.
   */
  @Get('bets/:id')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<BetResponseDto> {
    return this.betsService.findOne(id);
  }

  /**
   * Settles a bet with a final result status.
   *
   * @param id - Bet identifier.
   * @param dto - Settlement data.
   * @returns The settled bet.
   */
  @Patch('bets/:id/settle')
  settle(@Param('id', ParseIntPipe) id: number, @Body() dto: SettleBetDto): Promise<BetResponseDto> {
    return this.betsService.settle(id, dto);
  }

  /**
   * Cancels a pending bet owned by the authenticated fan.
   *
   * @param request - Authenticated request.
   * @param id - Bet identifier.
   * @param dto - Cancellation data.
   * @returns The cancelled bet.
   */
  @Patch('bets/:id/cancel')
  cancel(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelBetDto,
  ): Promise<BetResponseDto> {
    return this.betsService.cancel(request.authenticatedUserId, id, dto);
  }
}
