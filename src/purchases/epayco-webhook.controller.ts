import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { EpaycoWebhook } from '../common/guards/epayco-webhook.decorator';
import { PaymentSettlementService } from './payment-settlement.service';

@Controller('payments/epayco')
export class EpaycoWebhookController {
  constructor(private readonly settlement: PaymentSettlementService) {}

  @Post('confirmation')
  @HttpCode(200)
  @EpaycoWebhook()
  async confirm(@Body() body: unknown): Promise<void> {
    await this.settlement.settle(body);
  }
}
