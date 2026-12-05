import { Injectable } from '@nestjs/common';
import { ApplicationErrors } from '../common/errors/application-error';
import { FansService } from '../fans/fans.service';
import { PlayersService } from '../players/players.service';
import { CreateProfileDto, ProfileType } from './dto/create-profile.dto';

@Injectable()
export class ProfilesService {
  constructor(
    private readonly fans: FansService,
    private readonly players: PlayersService,
  ) {}

  async createForUser(
    dto: CreateProfileDto,
  ): Promise<{ userId: number; profileType: ProfileType }> {
    if (dto.profileType === ProfileType.FAN) {
      await this.fans.create(dto.userId);
    } else {
      if (!dto.player) {
        throw ApplicationErrors.invalidInput(
          'player data is required for a PLAYER profile',
        );
      }
      await this.players.createOwn(dto.userId, dto.player);
    }
    return { userId: dto.userId, profileType: dto.profileType };
  }
}
