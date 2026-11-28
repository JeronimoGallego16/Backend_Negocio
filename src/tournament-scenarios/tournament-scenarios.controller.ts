import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CreateTournamentScenarioDto } from './dto/create-tournament-scenario.dto';
import { TournamentScenarioResponseDto } from './dto/tournament-scenario-response.dto';
import { TournamentScenariosService } from './tournament-scenarios.service';

/**
 * HTTP endpoints for managing tournament-scenario assignments.
 */
@Controller('tournament-scenarios')
export class TournamentScenariosController {
  /**
   * Creates the tournament-scenarios controller.
   *
   * @param tournamentScenariosService - Service handling assignment logic.
   */
  constructor(
    private readonly tournamentScenariosService: TournamentScenariosService,
  ) {}

  /**
   * Assigns an active scenario to a tournament.
   *
   * @param dto - Tournament and scenario identifiers.
   * @returns The created or reactivated assignment.
   */
  @Post()
  assign(
    @Body() dto: CreateTournamentScenarioDto,
  ): Promise<TournamentScenarioResponseDto> {
    return this.tournamentScenariosService.assign(dto);
  }

  /**
   * Lists all assignments, including withdrawn assignments.
   *
   * @returns All assignments.
   */
  @Get()
  findAll(): Promise<TournamentScenarioResponseDto[]> {
    return this.tournamentScenariosService.findAll();
  }

  /**
   * Lists active assignments for a tournament.
   *
   * @param tournamentId - Tournament identifier from the route.
   * @returns Active scenario assignments.
   */
  @Get('tournament/:tournamentId')
  findByTournament(
    @Param('tournamentId', ParseIntPipe) tournamentId: number,
  ): Promise<TournamentScenarioResponseDto[]> {
    return this.tournamentScenariosService.findByTournament(tournamentId);
  }

  /**
   * Lists active assignments for a scenario.
   *
   * @param scenarioId - Scenario identifier from the route.
   * @returns Active tournament assignments.
   */
  @Get('scenario/:scenarioId')
  findByScenario(
    @Param('scenarioId', ParseIntPipe) scenarioId: number,
  ): Promise<TournamentScenarioResponseDto[]> {
    return this.tournamentScenariosService.findByScenario(scenarioId);
  }

  /**
   * Retrieves an assignment by identifier.
   *
   * @param id - Assignment identifier from the route.
   * @returns The matching assignment.
   */
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TournamentScenarioResponseDto> {
    return this.tournamentScenariosService.findOne(id);
  }

  /**
   * Withdraws an assignment while retaining its history.
   *
   * @param id - Assignment identifier from the route.
   * @returns The withdrawn assignment.
   */
  @Patch(':id/withdraw')
  withdraw(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TournamentScenarioResponseDto> {
    return this.tournamentScenariosService.withdraw(id);
  }

  /**
   * Permanently deletes an assignment without deleting its resources.
   *
   * @param id - Assignment identifier from the route.
   * @returns A confirmation message.
   */
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number): Promise<{ message: string }> {
    return this.tournamentScenariosService.remove(id);
  }
}
