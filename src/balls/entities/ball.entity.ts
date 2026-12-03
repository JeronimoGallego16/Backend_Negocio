import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Match } from '../../matches/entities/match.entity';

@Entity('balls')
@Unique('uq_balls_match_id', ['matchId'])
export class Ball {
  @PrimaryGeneratedColumn({ name: 'ball_id', type: 'int' })
  ballId!: number;

  @Column({ name: 'match_id', type: 'int' })
  matchId!: number;

  @OneToOne(() => Match, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'match_id', referencedColumnName: 'matchId' })
  match!: Relation<Match>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;
}
