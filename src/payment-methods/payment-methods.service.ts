import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { FanPaymentMethod } from '../fan-payment-methods/entities/fan-payment-method.entity';
import { PaymentMethodDto } from './dto/payment-method.dto';
import { PaymentMethodResponseDto } from './dto/payment-method-response.dto';
import {
  PaymentMethod,
  PaymentMethodStatus,
  PaymentMethodType,
} from './entities/payment-method.entity';
import { PaymentMethodMapper } from './mappers/payment-method.mapper';

/**
 * Business logic for managing the payment method catalog.
 */
@Injectable()
export class PaymentMethodsService {
  /**
   * Creates the payment methods service.
   *
   * @param paymentMethodRepository - Repository used for payment method persistence.
   * @param fanPaymentMethodRepository - Repository used to check fan associations.
   * @param paymentMethodMapper - Mapper for payment method entities and DTOs.
   */
  constructor(
    @InjectRepository(PaymentMethod)
    private readonly paymentMethodRepository: Repository<PaymentMethod>,
    @InjectRepository(FanPaymentMethod)
    private readonly fanPaymentMethodRepository: Repository<FanPaymentMethod>,
    private readonly paymentMethodMapper: PaymentMethodMapper,
  ) {}

  /**
   * Creates a payment method after validating required fields.
   *
   * @param dto - Data required to create the payment method.
   * @returns The created payment method.
   * @throws ApplicationError When required data is missing or invalid.
   */
  async create(dto: PaymentMethodDto): Promise<PaymentMethodResponseDto> {
    this.validateRequiredFields(dto);
    const entity = this.paymentMethodMapper.toEntity(dto);
    this.validateEntity(entity);
    await this.assertNameIsUnique(entity.name);
    const saved = await this.paymentMethodRepository.save(entity);
    return this.paymentMethodMapper.toResponseDto(saved);
  }

  /**
   * Retrieves all registered payment methods.
   *
   * @returns All payment methods.
   */
  async findAll(): Promise<PaymentMethodResponseDto[]> {
    const paymentMethods = await this.paymentMethodRepository.find({
      order: { paymentMethodId: 'ASC' },
    });
    return this.paymentMethodMapper.toResponseDtoList(paymentMethods);
  }

  /**
   * Retrieves a payment method by its identifier.
   *
   * @param id - Payment method identifier.
   * @returns The matching payment method.
   * @throws ApplicationError When the payment method does not exist.
   */
  async findOne(id: number): Promise<PaymentMethodResponseDto> {
    const paymentMethod = await this.findPaymentMethod(id);
    return this.paymentMethodMapper.toResponseDto(paymentMethod);
  }

  /**
   * Updates a payment method's supplied fields.
   *
   * @param id - Payment method identifier.
   * @param dto - Fields to update.
   * @returns The updated payment method.
   * @throws ApplicationError When the payment method is missing or invalid.
   */
  async update(id: number, dto: PaymentMethodDto): Promise<PaymentMethodResponseDto> {
    const paymentMethod = await this.findPaymentMethod(id);
    const merged = this.paymentMethodMapper.mergeEntity(paymentMethod, dto);
    this.validateEntity(merged);
    await this.assertNameIsUnique(merged.name, id);
    const saved = await this.paymentMethodRepository.save(merged);
    return this.paymentMethodMapper.toResponseDto(saved);
  }

  /**
   * Deactivates or removes a catalog payment method depending on associations.
   *
   * @param id - Payment method identifier.
   * @returns A confirmation message.
   * @throws ApplicationError When the payment method does not exist.
   */
  async remove(id: number): Promise<{ message: string }> {
    const paymentMethod = await this.findPaymentMethod(id);
    const associations = await this.fanPaymentMethodRepository.count({
      where: { paymentMethodId: id },
    });
    if (associations > 0) {
      paymentMethod.status = PaymentMethodStatus.INACTIVE;
      await this.paymentMethodRepository.save(paymentMethod);
      return { message: `Payment method #${id} deactivated successfully` };
    }
    await this.paymentMethodRepository.remove(paymentMethod);
    return { message: `Payment method #${id} deleted successfully` };
  }

  /**
   * Retrieves a payment method entity by its identifier.
   *
   * @param id - Payment method identifier.
   * @returns The matching payment method entity.
   * @throws ApplicationError When the payment method does not exist.
   */
  private async findPaymentMethod(id: number): Promise<PaymentMethod> {
    const paymentMethod = await this.paymentMethodRepository.findOne({
      where: { paymentMethodId: id },
    });
    if (!paymentMethod) {
      throw ApplicationErrors.notFound(`Payment method with id ${id} not found`);
    }
    return paymentMethod;
  }

  /**
   * Validates required fields for payment method creation.
   *
   * @param dto - Payment method data supplied by the caller.
   * @throws ApplicationError When required fields are missing.
   */
  private validateRequiredFields(dto: PaymentMethodDto): void {
    if (!dto.name?.trim() || dto.type === undefined) {
      throw ApplicationErrors.invalidInput('name and type are required');
    }
  }

  /**
   * Validates a payment method entity against business rules.
   *
   * @param entity - Payment method entity to validate.
   * @throws ApplicationError When the entity is invalid.
   */
  private validateEntity(entity: PaymentMethod): void {
    if (!entity.name?.trim()) {
      throw ApplicationErrors.invalidInput('name is required');
    }
    if (!Object.values(PaymentMethodType).includes(entity.type)) {
      throw ApplicationErrors.invalidInput('type must be a valid payment method type');
    }
    if (!Object.values(PaymentMethodStatus).includes(entity.status)) {
      throw ApplicationErrors.invalidInput('status must be a valid payment method status');
    }
  }

  /**
   * Ensures the payment method name is unique.
   *
   * @param name - Payment method name.
   * @param excludedId - Optional identifier to exclude during updates.
   * @throws ApplicationError When another payment method has the same name.
   */
  private async assertNameIsUnique(name: string, excludedId?: number): Promise<void> {
    const existing = await this.paymentMethodRepository.findOne({ where: { name } });
    if (existing && existing.paymentMethodId !== excludedId) {
      throw ApplicationErrors.conflict('A payment method with this name already exists');
    }
  }
}
