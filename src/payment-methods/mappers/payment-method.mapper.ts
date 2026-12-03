import { Injectable } from '@nestjs/common';
import { PaymentMethodDto } from '../dto/payment-method.dto';
import { PaymentMethodResponseDto } from '../dto/payment-method-response.dto';
import {
  PaymentMethod,
  PaymentMethodStatus,
} from '../entities/payment-method.entity';

/**
 * Maps payment method request data to entities and entities to responses.
 */
@Injectable()
export class PaymentMethodMapper {
  /**
   * Creates a payment method entity from request data.
   *
   * @param dto - Payment method data supplied by the caller.
   * @returns The populated payment method entity.
   */
  toEntity(dto: PaymentMethodDto): PaymentMethod {
    const entity = new PaymentMethod();
    this.mergeEntity(entity, dto);
    entity.status = dto.status ?? PaymentMethodStatus.ACTIVE;
    return entity;
  }

  /**
   * Applies supplied request fields to an existing payment method.
   *
   * @param entity - Existing payment method to update.
   * @param dto - Fields to merge into the payment method.
   * @returns The updated payment method entity.
   */
  mergeEntity(entity: PaymentMethod, dto: PaymentMethodDto): PaymentMethod {
    if (dto.name !== undefined) entity.name = dto.name.trim();
    if (dto.description !== undefined) {
      entity.description = dto.description?.trim() || null;
    }
    if (dto.type !== undefined) entity.type = dto.type;
    if (dto.status !== undefined) entity.status = dto.status;
    return entity;
  }

  /**
   * Converts a payment method entity to its response representation.
   *
   * @param entity - Payment method to convert.
   * @returns The payment method response DTO.
   */
  toResponseDto(entity: PaymentMethod): PaymentMethodResponseDto {
    return {
      paymentMethodId: entity.paymentMethodId,
      name: entity.name,
      description: entity.description ?? null,
      type: entity.type,
      status: entity.status,
    };
  }

  /**
   * Converts payment method entities to response DTOs.
   *
   * @param entities - Payment methods to convert.
   * @returns The corresponding response DTOs.
   */
  toResponseDtoList(entities: PaymentMethod[]): PaymentMethodResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
