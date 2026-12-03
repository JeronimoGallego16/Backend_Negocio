import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Supported payment method types available for fan operations.
 */
export enum PaymentMethodType {
  CARD = 'CARD',
  PSE = 'PSE',
  NEQUI = 'NEQUI',
  BANK_TRANSFER = 'BANK_TRANSFER',
  CASH = 'CASH',
}

/**
 * Availability states for a payment method.
 */
export enum PaymentMethodStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/**
 * Database entity representing a fan payment method.
 */
@Entity('payment_methods')
export class PaymentMethod {
  @PrimaryGeneratedColumn({ name: 'payment_method_id', type: 'int' })
  paymentMethodId!: number;

  @Column({ name: 'name', type: 'varchar', length: 100 })
  name!: string;

  @Column({ name: 'description', type: 'varchar', length: 255, nullable: true })
  description?: string | null;

  @Column({ name: 'type', type: 'varchar', length: 30 })
  type!: PaymentMethodType;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: PaymentMethodStatus.ACTIVE,
  })
  status!: PaymentMethodStatus;
}
