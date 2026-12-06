import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ServiceRoute,
  ServiceTokenGuard,
} from '../common/guards/service-token.guard';
import { CreateProfileDto, ProfileType } from './dto/create-profile.dto';
import { ProfilesService } from './profiles.service';

/** Called by ms_security during registration; authenticated with X-Service-Token. */
@Controller('internal/profiles')
@ServiceRoute()
@UseGuards(ServiceTokenGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Post()
  create(
    @Body() dto: CreateProfileDto,
  ): Promise<{ userId: number; profileType: ProfileType }> {
    return this.profiles.createForUser(dto);
  }
}
