import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Fan } from '../fans/entities/fan.entity';
import { PaymentMethod, PaymentMethodStatus, PaymentMethodType } from '../payment-methods/entities/payment-method.entity';
import { CreateFanPaymentMethodDto, UpdateFanPaymentMethodDto } from './dto/fan-payment-method.dto';
import { FanPaymentMethodResponseDto } from './dto/fan-payment-method-response.dto';
import { FanPaymentMethod, FanPaymentMethodStatus } from './entities/fan-payment-method.entity';
import { FanPaymentMethodMapper } from './mappers/fan-payment-method.mapper';

/**
 * Business logic for managing fan-owned payment methods.
 */
@Injectable()
export class FanPaymentMethodsService {
  /**
   * Creates the fan payment methods service.
   *
   * @param fanPaymentMethodRepository - Repository for fan payment methods.
   * @param fanRepository - Repository for fans.
   * @param paymentMethodRepository - Repository for payment method catalog.
   * @param fanPaymentMethodMapper - Mapper for fan payment method DTOs.
   */
  constructor(
    @InjectRepository(FanPaymentMethod)
    private readonly fanPaymentMethodRepository: Repository<FanPaymentMethod>,
    @InjectRepository(Fan)
    private readonly fanRepository: Repository<Fan>,
    @InjectRepository(PaymentMethod)
    private readonly paymentMethodRepository: Repository<PaymentMethod>,
    private readonly fanPaymentMethodMapper: FanPaymentMethodMapper,
  ) {}

  /**
   * Creates a payment method association for the authenticated fan.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param dto - Fan payment method data.
   * @returns The created fan payment method.
   */
  async create(fanUserId: number, dto: CreateFanPaymentMethodDto): Promise<FanPaymentMethodResponseDto> {
    const fan = await this.findActiveFan(fanUserId);
    const paymentMethod = await this.findActivePaymentMethod(dto.paymentMethodId);
    this.validateTypeRules(paymentMethod.type, dto.maskedReference);
    const entity = this.fanPaymentMethodMapper.toEntity(dto, fan, paymentMethod);
    await this.applyDefaultRule(entity);
    try {
      const saved = await this.fanPaymentMethodRepository.save(entity);
      return this.fanPaymentMethodMapper.toResponseDto(saved);
    } catch (error: unknown) {
      if (ApplicationErrors.isDuplicateKeyViolation(error)) {
        throw ApplicationErrors.conflict('A payment method with this alias already exists for this fan');
      }
      throw error;
    }
  }

  /**
   * Lists payment methods owned by the authenticated fan.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @returns Fan payment methods.
   */
  async findAllByFan(fanUserId: number): Promise<FanPaymentMethodResponseDto[]> {
    await this.findActiveFan(fanUserId);
    const entities = await this.fanPaymentMethodRepository.find({
      where: { fanId: String(fanUserId) },
      relations: { paymentMethod: true },
      order: { fanPaymentMethodId: 'ASC' },
    });
    return this.fanPaymentMethodMapper.toResponseDtoList(entities);
  }

  /**
   * Retrieves a fan payment method owned by the authenticated fan.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param id - Fan payment method identifier.
   * @returns The matching fan payment method.
   */
  async findOne(fanUserId: number, id: number): Promise<FanPaymentMethodResponseDto> {
    const entity = await this.findOwned(fanUserId, id);
    return this.fanPaymentMethodMapper.toResponseDto(entity);
  }

  /**
   * Updates a fan payment method owned by the authenticated fan.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param id - Fan payment method identifier.
   * @param dto - Fields to update.
   * @returns The updated fan payment method.
   */
  async update(fanUserId: number, id: number, dto: UpdateFanPaymentMethodDto): Promise<FanPaymentMethodResponseDto> {
    const entity = await this.findOwned(fanUserId, id);
    const merged = this.fanPaymentMethodMapper.mergeEntity(entity, dto);
    this.validateTypeRules(merged.paymentMethod.type, merged.maskedReference);
    await this.applyDefaultRule(merged);
    try {
      const saved = await this.fanPaymentMethodRepository.save(merged);
      return this.fanPaymentMethodMapper.toResponseDto(saved);
    } catch (error: unknown) {
      if (ApplicationErrors.isDuplicateKeyViolation(error)) {
        throw ApplicationErrors.conflict('A payment method with this alias already exists for this fan');
      }
      throw error;
    }
  }

  /**
   * Deactivates or removes a fan payment method when no bets reference it.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param id - Fan payment method identifier.
   * @returns A confirmation message.
   */
  async remove(fanUserId: number, id: number): Promise<{ message: string }> {
    const entity = await this.findOwned(fanUserId, id);
    const betCount = await this.fanPaymentMethodRepository.manager.count('bets', { where: { fanPaymentMethodId: id } });
    if (betCount > 0) {
      entity.status = FanPaymentMethodStatus.INACTIVE;
      entity.isDefault = false;
      await this.fanPaymentMethodRepository.save(entity);
      return { message: `Fan payment method #${id} deactivated successfully` };
    }
    await this.fanPaymentMethodRepository.remove(entity);
    return { message: `Fan payment method #${id} deleted successfully` };
  }

  /**
   * Finds an owned fan payment method.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param id - Fan payment method identifier.
   * @returns The owned entity.
   */
  private async findOwned(fanUserId: number, id: number): Promise<FanPaymentMethod> {
    await this.findActiveFan(fanUserId);
    const entity = await this.fanPaymentMethodRepository.findOne({
      where: { fanPaymentMethodId: id, fanId: String(fanUserId) },
      relations: { paymentMethod: true, fan: true },
    });
    if (!entity) {
      throw ApplicationErrors.notFound(`Fan payment method with id ${id} not found`);
    }
    return entity;
  }

  /**
   * Finds and validates an active fan.
   *
   * @param fanUserId - Fan identifier.
   * @returns The active fan.
   */
  private async findActiveFan(fanUserId: number): Promise<Fan> {
    const fan = await this.fanRepository.findOne({ where: { userId: String(fanUserId) } });
    if (!fan) throw ApplicationErrors.notFound('Fan not found for authenticated user');
    if (!fan.isActive) throw ApplicationErrors.conflict('Fan account is inactive');
    return fan;
  }

  /**
   * Finds and validates an active catalog payment method.
   *
   * @param paymentMethodId - Payment method identifier.
   * @returns The active payment method.
   */
  private async findActivePaymentMethod(paymentMethodId: number): Promise<PaymentMethod> {
    const paymentMethod = await this.paymentMethodRepository.findOne({ where: { paymentMethodId } });
    if (!paymentMethod) throw ApplicationErrors.notFound(`Payment method with id ${paymentMethodId} not found`);
    if (paymentMethod.status !== PaymentMethodStatus.ACTIVE) {
      throw ApplicationErrors.conflict('The selected payment method is not active');
    }
    return paymentMethod;
  }

  /**
   * Validates required fan payment method data by catalog type.
   *
   * @param type - Catalog payment method type.
   * @param maskedReference - Optional masked/non-sensitive reference.
   */
  private validateTypeRules(type: PaymentMethodType, maskedReference?: string | null): void {
    const hasReference = !!maskedReference?.trim();
    if ([PaymentMethodType.CARD, PaymentMethodType.PSE, PaymentMethodType.NEQUI, PaymentMethodType.BANK_TRANSFER].includes(type) && !hasReference) {
      throw ApplicationErrors.invalidInput(`maskedReference is required for ${type} payment methods`);
    }
  }

  /**
   * Ensures only one default fan payment method per fan.
   *
   * @param entity - Entity to persist.
   */
  private async applyDefaultRule(entity: FanPaymentMethod): Promise<void> {
    if (!entity.isDefault) return;
    await this.fanPaymentMethodRepository.update(
      { fanId: entity.fanId, isDefault: true },
      { isDefault: false },
    );
  }
}
