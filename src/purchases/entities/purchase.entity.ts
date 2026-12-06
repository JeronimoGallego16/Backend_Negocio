import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { Locality } from '../../localities/entities/locality.entity';
import { Match } from '../../matches/entities/match.entity';
import { Ticket } from '../../tickets/entities/ticket.entity';
import type { PaymentTransactionStatus } from './payment-transaction.entity';

export enum PurchaseStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PAID = 'PAID',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
  REVIEW_REQUIRED = 'REVIEW_REQUIRED',
}

@Entity('purchases')
export class Purchase {
  @PrimaryGeneratedColumn({ name: 'purchase_id', type: 'int' })
  purchaseId!: number;

  @Column({ name: 'reference', type: 'varchar', length: 36, unique: true })
  reference!: string;

  @Column({ name: 'fan_user_id', type: 'bigint' })
  fanUserId!: string;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'fan_user_id', referencedColumnName: 'userId' })
  fan!: Relation<Fan>;

  @Column({ name: 'match_id', type: 'int' })
  matchId!: number;

  @ManyToOne(() => Match, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'match_id', referencedColumnName: 'matchId' })
  match!: Relation<Match>;

  @Column({ name: 'locality_id', type: 'int' })
  localityId!: number;

  @ManyToOne(() => Locality, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'locality_id', referencedColumnName: 'localityId' })
  locality!: Relation<Locality>;

  @Column({ name: 'quantity', type: 'int' })
  quantity!: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 12, scale: 2 })
  unitPrice!: string;

  @Column({ name: 'total_amount', type: 'decimal', precision: 13, scale: 2 })
  totalAmount!: string;

  @Column({ name: 'currency', type: 'varchar', length: 3 })
  currency!: string;

  @Column({ name: 'status', type: 'varchar', length: 20 })
  status!: PurchaseStatus;

  @Column({ name: 'expires_at', type: 'datetime' })
  expiresAt!: Date;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @OneToMany(() => Ticket, (ticket) => ticket.purchase)
  tickets?: Relation<Ticket[]>;

  paymentAttempts?: Array<{ status: PaymentTransactionStatus; providerResponseCode: number | null }>;
}
