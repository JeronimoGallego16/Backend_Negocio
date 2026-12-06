import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/guards/security.guard';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { Purchase } from './entities/purchase.entity';
import { PurchaseHistoryItem, PurchasesService } from './purchases.service';
import { EpaycoCheckoutService } from './epayco-checkout.service';

@Controller('purchases')
export class PurchasesController {
  constructor(
    private readonly purchases: PurchasesService,
    private readonly checkout: EpaycoCheckoutService,
  ) {}

  @Get()
  findMine(@Req() request: AuthenticatedRequest): Promise<PurchaseHistoryItem[]> {
    return this.purchases.findMine(request.authenticatedUserId);
  }

  @Post('reservations')
  reserve(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateReservationDto,
  ): Promise<Purchase> {
    return this.purchases.reserve(request.authenticatedUserId, dto);
  }

  @Get(':reference')
  findOwn(
    @Req() request: AuthenticatedRequest,
    @Param('reference', ParseUUIDPipe) reference: string,
  ): Promise<Purchase> {
    return this.purchases.findOwn(request.authenticatedUserId, reference);
  }

  @Post(':reference/checkout')
  createCheckout(
    @Req() request: AuthenticatedRequest,
    @Param('reference', ParseUUIDPipe) reference: string,
  ): Promise<{ sessionId: string; test: true }> {
    return this.checkout.create(request.authenticatedUserId, reference);
  }
}
