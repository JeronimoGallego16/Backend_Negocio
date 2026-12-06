import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Purchase } from '../../purchases/entities/purchase.entity';

@Entity('tickets')
export class Ticket {
  @PrimaryGeneratedColumn({ name: 'ticket_id', type: 'int' })
  ticketId!: number;

  @Column({ name: 'code', type: 'varchar', length: 36, unique: true })
  code!: string;

  @Column({ name: 'purchase_id', type: 'int' })
  purchaseId!: number;

  @ManyToOne(() => Purchase, (purchase) => purchase.tickets, {
    nullable: false,
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'purchase_id', referencedColumnName: 'purchaseId' })
  purchase!: Relation<Purchase>;
}
