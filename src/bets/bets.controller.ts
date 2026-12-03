import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { BetResponseDto } from './dto/bet-response.dto';
import { CancelBetDto } from './dto/cancel-bet.dto';
import { CreateBetDto } from './dto/create-bet.dto';
import { SettleBetDto } from './dto/settle-bet.dto';
import { BetsService } from './bets.service';

/**
 * HTTP endpoints for managing bets.
 */
@Controller('bets')
export class BetsController {
  /**
   * Creates the bets controller.
   *
   * @param betsService - Service handling bet business logic.
   */
  constructor(private readonly betsService: BetsService) {}

  /**
   * Creates a bet.
   *
   * @param dto - Bet data from the request body.
   * @returns The created bet.
   */
  @Post()
  create(@Body() dto: CreateBetDto): Promise<BetResponseDto> {
    return this.betsService.create(dto);
  }

  /**
   * Lists all bets.
   *
   * @returns All bets.
   */
  @Get()
  findAll(): Promise<BetResponseDto[]> {
    return this.betsService.findAll();
  }

  /**
   * Retrieves a bet by identifier.
   *
   * @param id - Bet identifier from the route.
   * @returns The matching bet.
   */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<BetResponseDto> {
    return this.betsService.findOne(id);
  }

  /**
   * Settles a bet with a final result status.
   *
   * @param id - Bet identifier from the route.
   * @param dto - Settlement data.
   * @returns The settled bet.
   */
  @Patch(':id/settle')
  settle(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SettleBetDto,
  ): Promise<BetResponseDto> {
    return this.betsService.settle(id, dto);
  }

  /**
   * Cancels a pending bet when allowed by business rules.
   *
   * @param id - Bet identifier from the route.
   * @param dto - Cancellation data.
   * @returns The cancelled bet.
   */
  @Patch(':id/cancel')
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelBetDto,
  ): Promise<BetResponseDto> {
    return this.betsService.cancel(id, dto);
  }
}
