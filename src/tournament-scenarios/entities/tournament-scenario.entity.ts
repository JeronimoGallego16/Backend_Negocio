import { Scenario } from '../../scenarios/entities/scenario.entity';
import { Tournament } from '../../tournaments/entities/tournament.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

/**
 * Lifecycle states for a tournament and scenario assignment.
 */
export enum TournamentScenarioStatus {
  ASSIGNED = 'ASSIGNED',
  WITHDRAWN = 'WITHDRAWN',
}

/**
 * Database entity representing a scenario assigned to a tournament.
 */
@Entity('tournament_scenarios')
@Unique('uq_tournament_scenarios_tournament_scenario', ['tournament', 'scenario'])
export class TournamentScenario {
  @PrimaryGeneratedColumn({ name: 'tournament_scenario_id', type: 'int' })
  tournamentScenarioId!: number;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: TournamentScenarioStatus.ASSIGNED,
  })
  status!: TournamentScenarioStatus;

  @Column({ name: 'assigned_at', type: 'datetime' })
  assignedAt!: Date;

  @ManyToOne(() => Tournament, (tournament) => tournament.tournamentScenarios, {
    cascade: false,
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'tournament_id', referencedColumnName: 'tournamentId' })
  tournament!: Relation<Tournament>;

  @ManyToOne(() => Scenario, (scenario) => scenario.tournamentScenarios, {
    cascade: false,
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'scenario_id', referencedColumnName: 'scenarioId' })
  scenario!: Relation<Scenario>;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;
}
