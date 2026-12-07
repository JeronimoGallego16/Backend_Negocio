import { Injectable } from '@nestjs/common';
import { Fan } from '../../fans/entities/fan.entity';
import { PaymentMethod } from '../../payment-methods/entities/payment-method.entity';
import {
  CreateFanPaymentMethodDto,
  UpdateFanPaymentMethodDto,
} from '../dto/fan-payment-method.dto';
import { FanPaymentMethodResponseDto } from '../dto/fan-payment-method-response.dto';
import {
  FanPaymentMethod,
  FanPaymentMethodStatus,
} from '../entities/fan-payment-method.entity';

/**
 * Maps fan payment method request data to entities and responses.
 */
@Injectable()
export class FanPaymentMethodMapper {
  /**
   * Creates a fan payment method entity from request data.
   *
   * @param dto - Fan payment method creation data.
   * @param fan - Owning fan entity.
   * @param paymentMethod - Catalog payment method entity.
   * @returns The populated fan payment method entity.
   */
  toEntity(
    dto: CreateFanPaymentMethodDto,
    fan: Fan,
    paymentMethod: PaymentMethod,
  ): FanPaymentMethod {
    return Object.assign(new FanPaymentMethod(), {
      fan,
      fanId: fan.userId,
      paymentMethod,
      paymentMethodId: paymentMethod.paymentMethodId,
      alias: dto.alias.trim(),
      maskedReference: dto.maskedReference?.trim() || null,
      status: dto.status ?? FanPaymentMethodStatus.ACTIVE,
      isDefault: dto.isDefault ?? false,
    });
  }

  /**
   * Applies supplied fields to an existing fan payment method.
   *
   * @param entity - Existing fan payment method.
   * @param dto - Fields to merge.
   * @returns The updated fan payment method entity.
   */
  mergeEntity(
    entity: FanPaymentMethod,
    dto: UpdateFanPaymentMethodDto,
  ): FanPaymentMethod {
    if (dto.alias !== undefined) entity.alias = dto.alias.trim();
    if (dto.maskedReference !== undefined) {
      entity.maskedReference = dto.maskedReference?.trim() || null;
    }
    if (dto.status !== undefined) entity.status = dto.status;
    if (dto.isDefault !== undefined) entity.isDefault = dto.isDefault;
    return entity;
  }

  /**
   * Converts a fan payment method entity to its response DTO.
   *
   * @param entity - Fan payment method entity.
   * @returns The response DTO.
   */
  toResponseDto(entity: FanPaymentMethod): FanPaymentMethodResponseDto {
    return {
      fanPaymentMethodId: entity.fanPaymentMethodId,
      fanId: entity.fanId,
      paymentMethodId: entity.paymentMethodId ?? entity.paymentMethod?.paymentMethodId,
      alias: entity.alias,
      maskedReference: entity.maskedReference ?? null,
      status: entity.status,
      isDefault: entity.isDefault,
    };
  }

  /**
   * Converts fan payment method entities to response DTOs.
   *
   * @param entities - Fan payment method entities.
   * @returns Response DTOs.
   */
  toResponseDtoList(entities: FanPaymentMethod[]): FanPaymentMethodResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
