import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/guards/security.guard';
import { CreateFanPaymentMethodDto, UpdateFanPaymentMethodDto } from './dto/fan-payment-method.dto';
import { FanPaymentMethodResponseDto } from './dto/fan-payment-method-response.dto';
import { FanPaymentMethodsService } from './fan-payment-methods.service';

/**
 * HTTP endpoints for authenticated fans to manage their payment methods.
 */
@Controller('fans/me/payment-methods')
export class FanPaymentMethodsController {
  /**
   * Creates the fan payment methods controller.
   *
   * @param fanPaymentMethodsService - Service handling fan payment method logic.
   */
  constructor(private readonly fanPaymentMethodsService: FanPaymentMethodsService) {}

  /**
   * Creates a fan payment method for the authenticated fan.
   *
   * @param request - Authenticated request.
   * @param dto - Fan payment method creation data.
   * @returns The created fan payment method.
   */
  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateFanPaymentMethodDto): Promise<FanPaymentMethodResponseDto> {
    return this.fanPaymentMethodsService.create(request.authenticatedUserId, dto);
  }

  /**
   * Lists payment methods owned by the authenticated fan.
   *
   * @param request - Authenticated request.
   * @returns Fan payment methods.
   */
  @Get()
  findAll(@Req() request: AuthenticatedRequest): Promise<FanPaymentMethodResponseDto[]> {
    return this.fanPaymentMethodsService.findAllByFan(request.authenticatedUserId);
  }

  /**
   * Retrieves a fan payment method owned by the authenticated fan.
   *
   * @param request - Authenticated request.
   * @param id - Fan payment method identifier.
   * @returns The matching fan payment method.
   */
  @Get(':id')
  findOne(@Req() request: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number): Promise<FanPaymentMethodResponseDto> {
    return this.fanPaymentMethodsService.findOne(request.authenticatedUserId, id);
  }

  /**
   * Updates a fan payment method owned by the authenticated fan.
   *
   * @param request - Authenticated request.
   * @param id - Fan payment method identifier.
   * @param dto - Fields to update.
   * @returns The updated fan payment method.
   */
  @Patch(':id')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateFanPaymentMethodDto,
  ): Promise<FanPaymentMethodResponseDto> {
    return this.fanPaymentMethodsService.update(request.authenticatedUserId, id, dto);
  }

  /**
   * Deletes or deactivates a fan payment method owned by the authenticated fan.
   *
   * @param request - Authenticated request.
   * @param id - Fan payment method identifier.
   * @returns A confirmation message.
   */
  @Delete(':id')
  remove(@Req() request: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number): Promise<{ message: string }> {
    return this.fanPaymentMethodsService.remove(request.authenticatedUserId, id);
  }
}
