import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Purchase } from './purchase.entity';

export enum PaymentTransactionStatus {
  ISSUED = 'ISSUED',
  REVIEW_REQUIRED = 'REVIEW_REQUIRED',
  OBSERVED = 'OBSERVED',
}

@Entity('payment_transactions')
export class PaymentTransaction {
  @PrimaryGeneratedColumn({ name: 'payment_transaction_id', type: 'int' })
  paymentTransactionId!: number;

  @Column({ name: 'purchase_id', type: 'int' })
  purchaseId!: number;

  @ManyToOne(() => Purchase, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'purchase_id', referencedColumnName: 'purchaseId' })
  purchase!: Relation<Purchase>;

  @Column({ name: 'provider_reference', type: 'varchar', length: 100, unique: true })
  providerReference!: string;

  @Column({ name: 'provider_transaction_id', type: 'varchar', length: 100, unique: true })
  providerTransactionId!: string;

  @Column({ name: 'amount', type: 'decimal', precision: 13, scale: 2 })
  amount!: string;

  @Column({ name: 'currency', type: 'varchar', length: 3 })
  currency!: string;

  @Column({ name: 'status', type: 'varchar', length: 20 })
  status!: PaymentTransactionStatus;

  @Column({ name: 'provider_response_code', type: 'int', nullable: true })
  providerResponseCode!: number | null;

  @Column({ name: 'recorded_at', type: 'datetime' })
  recordedAt!: Date;
}
