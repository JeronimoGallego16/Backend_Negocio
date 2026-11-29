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
import { CreateLocalityDto } from './dto/create-locality.dto';
import { LocalityResponseDto } from './dto/locality-response.dto';
import { UpdateLocalityDto } from './dto/update-locality.dto';
import { LocalitiesService } from './localities.service';

/**
 * HTTP endpoints for managing scenario localities.
 */
@Controller('localities')
export class LocalitiesController {
  /**
   * Creates the localities controller.
   *
   * @param localitiesService - Service handling locality business logic.
   */
  constructor(private readonly localitiesService: LocalitiesService) {}

  /**
   * Creates a locality.
   *
   * @param dto - Locality data from the request body.
   * @returns The created locality.
   */
  @Post()
  create(@Body() dto: CreateLocalityDto): Promise<LocalityResponseDto> {
    return this.localitiesService.create(dto);
  }

  /**
   * Lists all localities.
   *
   * @returns All registered localities.
   */
  @Get()
  findAll(): Promise<LocalityResponseDto[]> {
    return this.localitiesService.findAll();
  }

  /**
   * Lists localities belonging to a scenario.
   *
   * @param scenarioId - Scenario identifier from the route.
   * @returns Localities registered under the scenario.
   */
  @Get('scenario/:scenarioId')
  findByScenario(
    @Param('scenarioId', ParseIntPipe) scenarioId: number,
  ): Promise<LocalityResponseDto[]> {
    return this.localitiesService.findByScenario(scenarioId);
  }

  /**
   * Retrieves a locality by identifier.
   *
   * @param id - Locality identifier from the route.
   * @returns The matching locality.
   */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<LocalityResponseDto> {
    return this.localitiesService.findOne(id);
  }

  /**
   * Updates a locality.
   *
   * @param id - Locality identifier from the route.
   * @param dto - Fields to update.
   * @returns The updated locality.
   */
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLocalityDto,
  ): Promise<LocalityResponseDto> {
    return this.localitiesService.update(id, dto);
  }

  /**
   * Permanently deletes a locality.
   *
   * @param id - Locality identifier from the route.
   * @returns A confirmation message.
   */
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number): Promise<{ message: string }> {
    return this.localitiesService.remove(id);
  }
}
