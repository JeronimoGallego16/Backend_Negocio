import { TournamentScenario } from '../../tournament-scenarios/entities/tournament-scenario.entity';
import { Locality } from '../../localities/entities/locality.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

/**
 * Availability states for a sports venue.
 */
export enum ScenarioStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/**
 * Database entity representing a sports venue or nested venue space.
 */
@Entity('scenarios')
export class Scenario {
  @PrimaryGeneratedColumn({ name: 'scenario_id', type: 'int' })
  scenarioId!: number;

  @Column({ name: 'name', type: 'varchar', length: 150 })
  name!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'address', type: 'varchar', length: 255 })
  address!: string;

  @Column({ name: 'city', type: 'varchar', length: 100 })
  city!: string;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: ScenarioStatus.ACTIVE,
  })
  status!: ScenarioStatus;

  @ManyToOne(() => Scenario, (scenario) => scenario.children, {
    cascade: false,
    nullable: true,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({
    name: 'parent_scenario_id',
    referencedColumnName: 'scenarioId',
  })
  parentScenario?: Relation<Scenario> | null;

  @OneToMany(() => Scenario, (scenario) => scenario.parentScenario, {
    cascade: false,
  })
  children?: Relation<Scenario[]>;

  @OneToMany(
    () => TournamentScenario,
    (tournamentScenario) => tournamentScenario.scenario,
    { cascade: false },
  )
  tournamentScenarios?: Relation<TournamentScenario[]>;

  @OneToMany(() => Locality, (locality) => locality.scenario, {
    cascade: false,
  })
  localities?: Relation<Locality[]>;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;
}
