import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { FanPaymentMethod } from '../../fan-payment-methods/entities/fan-payment-method.entity';
import { Match } from '../../matches/entities/match.entity';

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
 * Database entity representing a bet placed by a fan on a match.
 */
@Entity('bets')
export class Bet {
  @PrimaryGeneratedColumn({ name: 'bet_id', type: 'int' })
  betId!: number;

  @Column({ name: 'fan_id', type: 'bigint' })
  fanId!: string;

  @ManyToOne(() => Fan, { cascade: false, nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'fan_id', referencedColumnName: 'userId' })
  fan!: Fan;

  @Column({ name: 'match_id', type: 'int' })
  matchId!: number;

  @ManyToOne(() => Match, { cascade: false, nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'match_id', referencedColumnName: 'matchId' })
  match!: Match;

  @Column({ name: 'fan_payment_method_id', type: 'int' })
  fanPaymentMethodId!: number;

  @ManyToOne(() => FanPaymentMethod, (fanPaymentMethod) => fanPaymentMethod.bets, {
    cascade: false,
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'fan_payment_method_id', referencedColumnName: 'fanPaymentMethodId' })
  fanPaymentMethod!: FanPaymentMethod;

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
