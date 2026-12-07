import {
  PaymentMethodStatus,
  PaymentMethodType,
} from '../entities/payment-method.entity';

/**
 * Response data representing a payment method.
 */
export class PaymentMethodResponseDto {
  paymentMethodId!: number;
  name!: string;
  description!: string | null;
  type!: PaymentMethodType;
  status!: PaymentMethodStatus;
}
