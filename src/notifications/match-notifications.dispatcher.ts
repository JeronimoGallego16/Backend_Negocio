import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { MatchNotificationDispatchDto } from './dto/match-notification.dto';

/**
 * Sends match notification dispatch requests to the security service.
 */
@Injectable()
export class MatchNotificationsDispatcher {
  private readonly logger = new Logger(MatchNotificationsDispatcher.name);

  /**
   * Creates the match notifications dispatcher.
   *
   * @param configService - Configuration service used to resolve integration settings.
   */
  constructor(private readonly configService: ConfigService) {}

  /**
   * Dispatches a match notification event to the security service.
   *
   * @param payload - Notification dispatch payload.
   * @returns A promise that resolves when the dispatch attempt completes.
   */
  async dispatch(payload: MatchNotificationDispatchDto): Promise<void> {
    if (!this.isEnabled()) {
      return;
    }

    const baseUrl = this.configService.get<string>('MS_SECURITY');
    const serviceToken = this.configService.get<string>('INTERNAL_SERVICE_TOKEN');
    if (!baseUrl || !serviceToken) {
      this.logger.warn('Match notification dispatch skipped: missing MS_SECURITY or INTERNAL_SERVICE_TOKEN');
      return;
    }

    try {
      await axios.post(
        `${baseUrl}/api/internal/notifications/match-event`,
        payload,
        {
          headers: {
            'X-Service-Token': serviceToken,
          },
          timeout: 5000,
        },
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.logger.warn(`Match notification dispatch failed for match ${payload.matchId}: ${message}`);
    }
  }

  private isEnabled(): boolean {
    const value = this.configService.get<string>('NOTIFICATIONS_DISPATCH_ENABLED');
    if (value === undefined || value === '') {
      return true;
    }
    return value.toLowerCase() !== 'false';
  }
}
