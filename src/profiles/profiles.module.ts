import { Module } from '@nestjs/common';
import { FansModule } from '../fans/fans.module';
import { PlayersModule } from '../players/players.module';
import { ServiceTokenGuard } from '../common/guards/service-token.guard';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [FansModule, PlayersModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, ServiceTokenGuard],
})
export class ProfilesModule {}
