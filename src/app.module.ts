import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SecurityGuard } from './common/guards/security.guard';
import { AnnotationsModule } from './annotations/annotations.module';
import { Annotation } from './annotations/entities/annotation.entity';
import { Match } from './matches/entities/match.entity';
import { MatchesModule } from './matches/matches.module';
import { TeamSport } from './team-sports/entities/team-sport.entity';
import { Tournament } from './tournaments/entities/tournament.entity';
import { Registration } from './registrations/entities/registration.entity';
import { Phase } from './phases/entities/phase.entity';
import { GroupPhase } from './phases/entities/group-phase.entity';
import { FinalPhase } from './phases/entities/final.entity';
import { CompetitionGroup } from './groups/entities/competition-group.entity';
import { PlayersModule } from './players/players.module';
import { PlayerProfileModule } from './players/player-profile.module';
import { PlayerTeam } from './player-teams/entities/player-team.entity';
import { PlayerSkill } from './player-skills/entities/player-skill.entity';
import { Skill } from './skills/entities/skill.entity';
import { Player } from './players/entities/player.entity';
import { PlayerSkillsModule } from './player-skills/player-skills.module';
import { PlayerTeamsModule } from './player-teams/player-teams.module';
import { SkillsModule } from './skills/skills.module';
import { SportsModule } from './sports/sports.module';
import { Sport } from './sports/entities/sport.entity';
import { TeamsModule } from './teams/teams.module';
import { Team } from './teams/entities/team.entity';
import { TournamentsModule } from './tournaments/tournaments.module';
import { RegistrationsModule } from './registrations/registrations.module';
import { PhasesModule } from './phases/phases.module';
import { TeamSportsModule } from './team-sports/team-sports.module';
import { GroupsModule } from './groups/groups.module';
import { Scenario } from './scenarios/entities/scenario.entity';
import { ScenariosModule } from './scenarios/scenarios.module';
import { TournamentScenario } from './tournament-scenarios/entities/tournament-scenario.entity';
import { TournamentScenariosModule } from './tournament-scenarios/tournament-scenarios.module';
import { Locality } from './localities/entities/locality.entity';
import { LocalitiesModule } from './localities/localities.module';
import { PaymentMethod } from './payment-methods/entities/payment-method.entity';
import { PaymentMethodsModule } from './payment-methods/payment-methods.module';
import { Bet } from './bets/entities/bet.entity';
import { BetsModule } from './bets/bets.module';
import { Fan } from './fans/entities/fan.entity';
import { FansModule } from './fans/fans.module';
import { FanTeam } from './fan-teams/entities/fan-team.entity';
import { FanTeamsModule } from './fan-teams/fan-teams.module';
import { ProfilesModule } from './profiles/profiles.module';
import { Ball } from './balls/entities/ball.entity';
import { BallsModule } from './balls/balls.module';
import { SpatialPosition } from './spatial-positions/entities/spatial-position.entity';
import { SpatialPositionsModule } from './spatial-positions/spatial-positions.module';
import { FanPaymentMethod } from './fan-payment-methods/entities/fan-payment-method.entity';
import { FanPaymentMethodsModule } from './fan-payment-methods/fan-payment-methods.module';
import { Purchase } from './purchases/entities/purchase.entity';
import { PaymentTransaction } from './purchases/entities/payment-transaction.entity';
import { PurchasesModule } from './purchases/purchases.module';
import { Ticket } from './tickets/entities/ticket.entity';
import { ChatConversation } from './chat/entities/chat-conversation.entity';
import { ChatMessage } from './chat/entities/chat-message.entity';
import { ChatModule } from './chat/chat.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'mysql',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USER'),
        password: configService.get<string>('DB_PASS'),
        database: configService.get<string>('DB_NAME'),
        entities: [
          Team,
          Sport,
          Match,
          Annotation,
          TeamSport,
          Tournament,
          Registration,
          Phase,
          GroupPhase,
          FinalPhase,
          CompetitionGroup,
          Player,
          Skill,
          PlayerSkill,
          PlayerTeam,
          Scenario,
          TournamentScenario,
          Locality,
          PaymentMethod,
          FanPaymentMethod,
          Bet,
          Fan,
          FanTeam,
          Ball,
          SpatialPosition,
          Purchase,
          PaymentTransaction,
          Ticket,
          ChatConversation,
          ChatMessage,
        ],
        synchronize: false,
      }),
    }),
    TeamsModule,
    SportsModule,
    MatchesModule,
    PlayersModule,
    SkillsModule,
    PlayerSkillsModule,
    PlayerTeamsModule,
    PlayerProfileModule,
    AnnotationsModule,
    TournamentsModule,
    RegistrationsModule,
    PhasesModule,
    TeamSportsModule,
    GroupsModule,
    ScenariosModule,
    TournamentScenariosModule,
    LocalitiesModule,
    PaymentMethodsModule,
    FanPaymentMethodsModule,
    BetsModule,
    FansModule,
    FanTeamsModule,
    ProfilesModule,
    BallsModule,
    SpatialPositionsModule,
    PurchasesModule,
    ChatModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: SecurityGuard,
    },
  ],
})
export class AppModule {}
