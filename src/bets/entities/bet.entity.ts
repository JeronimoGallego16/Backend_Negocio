import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Supported lifecycle states for a bet.
 */
export enum BetStatus {
  PENDING = 'PENDING',
  WON = 'WON',
  LOST = 'LOST',
  VOIDED = 'VOIDED',
  CANCELLED = 'CANCELLED',
}

/**
 * Database entity representing a bet placed on a match.
 */
@Entity('bets')
export class Bet {
  @PrimaryGeneratedColumn({ name: 'bet_id', type: 'int' })
  betId!: number;

  @Column({ name: 'stake', type: 'decimal', precision: 12, scale: 2 })
  stake!: string;

  @Column({ name: 'placed_at', type: 'datetime' })
  placedAt!: Date;

  @Column({ name: 'odds', type: 'decimal', precision: 8, scale: 3 })
  odds!: string;

  @Column({ name: 'selection', type: 'varchar', length: 100 })
  selection!: string;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: BetStatus.PENDING,
  })
  status!: BetStatus;

  @Column({
    name: 'payout_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: '0.00',
  })
  payoutAmount!: string;

  @Column({ name: 'settled_at', type: 'datetime', nullable: true })
  settledAt?: Date | null;
}
