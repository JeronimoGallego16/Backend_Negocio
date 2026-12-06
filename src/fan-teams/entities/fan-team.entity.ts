import { Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import type { Relation } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { Team } from '../../teams/entities/team.entity';

/**
 * Database entity representing an association between a fan and a team of interest.
 */
@Entity('fan_teams')
@Unique('uq_fan_teams_fan_team', ['fan', 'team'])
export class FanTeam {
  @PrimaryGeneratedColumn({ name: 'fan_team_id', type: 'int' })
  fanTeamId!: number;

  @ManyToOne(() => Fan, (fan) => fan.fanTeams, {
    cascade: false,
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'fan_user_id', referencedColumnName: 'userId' })
  fan!: Relation<Fan>;

  @ManyToOne(() => Team, (team) => team.fanTeams, {
    cascade: false,
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'team_id', referencedColumnName: 'teamId' })
  team!: Relation<Team>;
}
