import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/guards/security.guard';
import { CreateFanTeamDto } from './dto/create-fan-team.dto';
import { FanTeamResponseDto } from './dto/fan-team-response.dto';
import { FanTeamsService } from './fan-teams.service';

/**
 * HTTP endpoints for managing fan-team associations.
 */
@Controller()
export class FanTeamsController {
  /**
   * Creates the fan-teams controller.
   *
   * @param fanTeamsService - Service handling fan-team association business logic.
   */
  constructor(private readonly fanTeamsService: FanTeamsService) {}

  /**
   * Associates the authenticated fan with a team.
   *
   * @param request - Authenticated request.
   * @param dto - Team association data.
   * @returns The created fan-team association.
   */
  @Post('fans/me/teams')
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateFanTeamDto,
  ): Promise<FanTeamResponseDto> {
    return this.fanTeamsService.create(request.authenticatedUserId, dto);
  }

  /**
   * Lists teams associated with the authenticated fan.
   *
   * @param request - Authenticated request.
   * @returns Team associations for the authenticated fan.
   */
  @Get('fans/me/teams')
  findMine(@Req() request: AuthenticatedRequest): Promise<FanTeamResponseDto[]> {
    return this.fanTeamsService.findTeamsByFan(request.authenticatedUserId);
  }

  /**
   * Removes an association between the authenticated fan and a team.
   *
   * @param request - Authenticated request.
   * @param teamId - Team identifier.
   * @returns A confirmation message.
   */
  @Delete('fans/me/teams/:teamId')
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('teamId', ParseIntPipe) teamId: number,
  ): Promise<{ message: string }> {
    return this.fanTeamsService.remove(request.authenticatedUserId, teamId);
  }

  /**
   * Lists fans associated with a team.
   *
   * @param teamId - Team identifier.
   * @returns Fan associations for the team.
   */
  @Get('teams/:teamId/fans')
  findFansByTeam(
    @Param('teamId', ParseIntPipe) teamId: number,
  ): Promise<FanTeamResponseDto[]> {
    return this.fanTeamsService.findFansByTeam(teamId);
  }
}
