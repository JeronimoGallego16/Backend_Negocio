import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Ball } from '../../balls/entities/ball.entity';
import { Match } from '../../matches/entities/match.entity';
import { Player } from '../../players/entities/player.entity';

@Entity('spatial_positions')
@Index('ix_positions_match_recorded', ['matchId', 'recordedAt'])
@Index('ix_positions_player_recorded', ['playerId', 'recordedAt'])
@Index('ix_positions_ball_recorded', ['ballId', 'recordedAt'])
export class SpatialPosition {
  @PrimaryGeneratedColumn({ name: 'position_id', type: 'int' })
  positionId!: number;

  @Column({ name: 'match_id', type: 'int' })
  matchId!: number;

  @ManyToOne(() => Match, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'match_id' })
  match!: Relation<Match>;

  @Column({ name: 'player_id', type: 'int', nullable: true })
  playerId!: number | null;

  @ManyToOne(() => Player, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'player_id' })
  player!: Relation<Player | null>;

  @Column({ name: 'ball_id', type: 'int', nullable: true })
  ballId!: number | null;

  @ManyToOne(() => Ball, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ball_id' })
  ball!: Relation<Ball | null>;

  @Column({ name: 'x', type: 'double' })
  x!: number;

  @Column({ name: 'y', type: 'double' })
  y!: number;

  @CreateDateColumn({ name: 'recorded_at', type: 'datetime', precision: 6 })
  recordedAt!: Date;
}
