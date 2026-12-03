import { IsIn, IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import {
  PaymentMethodStatus,
  PaymentMethodType,
} from '../entities/payment-method.entity';

/**
 * Request data for creating or updating a payment method catalog entry.
 */
export class PaymentMethodDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string | null;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(Object.values(PaymentMethodType))
  type?: PaymentMethodType;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(Object.values(PaymentMethodStatus))
  status?: PaymentMethodStatus;
}
