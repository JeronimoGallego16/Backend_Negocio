import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/guards/security.guard';
import { PlayerDto } from './dto/player.dto';
import { PlayerResponseDto } from './dto/player-response.dto';
import { PlayersService } from './players.service';

@Controller('players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @Post()
  create(@Body() dto: PlayerDto): Promise<PlayerResponseDto> {
    return this.playersService.create(dto);
  }

  @Post('me')
  createOwn(
    @Req() request: AuthenticatedRequest,
    @Body() dto: PlayerDto,
  ): Promise<PlayerResponseDto> {
    return this.playersService.createOwn(request.authenticatedUserId, dto);
  }

  @Get('me')
  findOwn(@Req() request: AuthenticatedRequest): Promise<PlayerResponseDto> {
    return this.playersService.findOwn(request.authenticatedUserId);
  }

  @Get()
  findAll(): Promise<PlayerResponseDto[]> {
    return this.playersService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<PlayerResponseDto> {
    return this.playersService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PlayerDto,
  ): Promise<PlayerResponseDto> {
    return this.playersService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.playersService.remove(id);
  }
}
