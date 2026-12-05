import { Scenario } from '../../scenarios/entities/scenario.entity';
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
 * Controlled types for audience areas within a sports venue.
 */
export enum LocalityType {
  GENERAL = 'GENERAL',
  NORTH = 'NORTH',
  SOUTH = 'SOUTH',
  EAST = 'EAST',
  WEST = 'WEST',
  VIP = 'VIP',
  TRIBUNE = 'TRIBUNE',
}

/**
 * Availability states for a scenario locality.
 */
export enum LocalityStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/**
 * Database entity representing an audience area within a sports scenario.
 */
@Entity('localities')
@Unique('uq_localities_scenario_name', ['scenario', 'name'])
export class Locality {
  @PrimaryGeneratedColumn({ name: 'locality_id', type: 'int' })
  localityId!: number;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name!: string;

  @Column({ name: 'type', type: 'varchar', length: 20 })
  type!: LocalityType;

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'capacity', type: 'int' })
  capacity!: number;

  @Column({ name: 'ticket_price', type: 'decimal', precision: 12, scale: 2, nullable: true })
  ticketPrice!: string | null;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: LocalityStatus.ACTIVE,
  })
  status!: LocalityStatus;

  @ManyToOne(() => Scenario, (scenario) => scenario.localities, {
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
