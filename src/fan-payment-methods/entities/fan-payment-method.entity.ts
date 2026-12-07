import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Bet } from '../../bets/entities/bet.entity';
import { Fan } from '../../fans/entities/fan.entity';
import { PaymentMethod } from '../../payment-methods/entities/payment-method.entity';

/**
 * Availability states for a fan payment method association.
 */
export enum FanPaymentMethodStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/**
 * Database entity representing a fan-owned payment method association.
 */
@Entity('fan_payment_methods')
@Unique('uq_fan_payment_methods_fan_alias', ['fan', 'alias'])
export class FanPaymentMethod {
  @PrimaryGeneratedColumn({ name: 'fan_payment_method_id', type: 'int' })
  fanPaymentMethodId!: number;

  @Column({ name: 'fan_id', type: 'bigint' })
  fanId!: string;

  @ManyToOne(() => Fan, { cascade: false, nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'fan_id', referencedColumnName: 'userId' })
  fan!: Fan;

  @Column({ name: 'payment_method_id', type: 'int' })
  paymentMethodId!: number;

  @ManyToOne(() => PaymentMethod, (paymentMethod) => paymentMethod.fanPaymentMethods, {
    cascade: false,
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'payment_method_id', referencedColumnName: 'paymentMethodId' })
  paymentMethod!: PaymentMethod;

  @Column({ name: 'alias', type: 'varchar', length: 100 })
  alias!: string;

  @Column({ name: 'masked_reference', type: 'varchar', length: 255, nullable: true })
  maskedReference?: string | null;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: FanPaymentMethodStatus.ACTIVE,
  })
  status!: FanPaymentMethodStatus;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault!: boolean;

  @OneToMany(() => Bet, (bet) => bet.fanPaymentMethod, { cascade: false })
  bets?: Bet[];
}
