import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { FanPaymentMethodStatus } from '../entities/fan-payment-method.entity';

/**
 * Request data for creating a fan payment method.
 */
export class CreateFanPaymentMethodDto {
  @IsInt()
  @Min(1)
  paymentMethodId!: number;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  alias!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  maskedReference?: string | null;

  @IsOptional()
  @IsIn(Object.values(FanPaymentMethodStatus))
  status?: FanPaymentMethodStatus;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

/**
 * Request data for updating a fan payment method.
 */
export class UpdateFanPaymentMethodDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  alias?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  maskedReference?: string | null;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(Object.values(FanPaymentMethodStatus))
  status?: FanPaymentMethodStatus;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isDefault?: boolean;
}
