import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { PaymentMethodDto } from './dto/payment-method.dto';
import { PaymentMethodResponseDto } from './dto/payment-method-response.dto';
import { PaymentMethodsService } from './payment-methods.service';

/**
 * HTTP endpoints for managing payment methods.
 */
@Controller('payment-methods')
export class PaymentMethodsController {
  /**
   * Creates the payment methods controller.
   *
   * @param paymentMethodsService - Service handling payment method business logic.
   */
  constructor(private readonly paymentMethodsService: PaymentMethodsService) {}

  /**
   * Creates a payment method.
   *
   * @param dto - Payment method data from the request body.
   * @returns The created payment method.
   */
  @Post()
  create(@Body() dto: PaymentMethodDto): Promise<PaymentMethodResponseDto> {
    return this.paymentMethodsService.create(dto);
  }

  /**
   * Lists all payment methods.
   *
   * @returns All payment methods.
   */
  @Get()
  findAll(): Promise<PaymentMethodResponseDto[]> {
    return this.paymentMethodsService.findAll();
  }

  /**
   * Retrieves a payment method by identifier.
   *
   * @param id - Payment method identifier from the route.
   * @returns The matching payment method.
   */
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<PaymentMethodResponseDto> {
    return this.paymentMethodsService.findOne(id);
  }

  /**
   * Updates a payment method's supplied fields.
   *
   * @param id - Payment method identifier from the route.
   * @param dto - Fields to update.
   * @returns The updated payment method.
   */
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PaymentMethodDto,
  ): Promise<PaymentMethodResponseDto> {
    return this.paymentMethodsService.update(id, dto);
  }

  /**
   * Deactivates a payment method when it cannot be physically removed.
   *
   * @param id - Payment method identifier from the route.
   * @returns A confirmation message.
   */
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number): Promise<{ message: string }> {
    return this.paymentMethodsService.remove(id);
  }
}
