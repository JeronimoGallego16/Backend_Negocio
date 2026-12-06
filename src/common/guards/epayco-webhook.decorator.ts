import { SetMetadata } from '@nestjs/common';

export const EPAYCO_WEBHOOK_ROUTE = 'epaycoWebhookRoute';
export const EpaycoWebhook = () => SetMetadata(EPAYCO_WEBHOOK_ROUTE, true);
