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
import { ScenarioDto } from './dto/scenario.dto';
import { ScenarioResponseDto } from './dto/scenario-response.dto';
import { ScenariosService } from './scenarios.service';

/**
 * HTTP endpoints for managing sports venues.
 */
@Controller('scenarios')
export class ScenariosController {
  /**
   * Creates the scenarios controller.
   *
   * @param scenariosService - Service handling scenario business logic.
   */
  constructor(private readonly scenariosService: ScenariosService) {}

  /**
   * Creates a scenario.
   *
   * @param dto - Scenario data from the request body.
   * @returns The created scenario.
   */
  @Post()
  create(@Body() dto: ScenarioDto): Promise<ScenarioResponseDto> {
    return this.scenariosService.create(dto);
  }

  /**
   * Lists all scenarios.
   *
   * @returns All registered scenarios.
   */
  @Get()
  findAll(): Promise<ScenarioResponseDto[]> {
    return this.scenariosService.findAll();
  }

  /**
   * Retrieves a scenario by identifier.
   *
   * @param id - Scenario identifier from the route.
   * @returns The matching scenario.
   */
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ScenarioResponseDto> {
    return this.scenariosService.findOne(id);
  }

  /**
   * Updates a scenario.
   *
   * @param id - Scenario identifier from the route.
   * @param dto - Scenario fields to update.
   * @returns The updated scenario.
   */
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ScenarioDto,
  ): Promise<ScenarioResponseDto> {
    return this.scenariosService.update(id, dto);
  }

  /**
   * Permanently deletes a scenario without dependent records.
   *
   * @param id - Scenario identifier from the route.
   * @returns A confirmation message.
   */
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number): Promise<{ message: string }> {
    return this.scenariosService.remove(id);
  }
}
