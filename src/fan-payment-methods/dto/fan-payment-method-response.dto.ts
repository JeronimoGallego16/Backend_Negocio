import { FanPaymentMethodStatus } from '../entities/fan-payment-method.entity';

/**
 * Response data representing a fan payment method.
 */
export class FanPaymentMethodResponseDto {
  fanPaymentMethodId!: number;
  fanId!: string;
  paymentMethodId!: number;
  alias!: string;
  maskedReference!: string | null;
  status!: FanPaymentMethodStatus;
  isDefault!: boolean;
}
