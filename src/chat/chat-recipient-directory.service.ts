import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

/**
 * Profile types eligible to participate in direct chat.
 */
export type ChatProfileType = 'FAN' | 'PLAYER';

/**
 * Minimal identity data returned by the security-service directory.
 */
export interface ChatRecipient {
  userId: number;
  profileType: ChatProfileType;
}

/**
 * Resolves eligible chat recipients through the security-service directory.
 */
@Injectable()
export class ChatRecipientDirectory {
  private readonly logger = new Logger(ChatRecipientDirectory.name);

  /**
   * Creates the recipient directory client.
   *
   * @param configService - Source of the security URL and dedicated lookup credential.
   */
  constructor(private readonly configService: ConfigService) {}

  /**
   * Looks up a FAN or PLAYER account by normalized email.
   *
   * @param email - Normalized recipient email address.
   * @returns Minimal account identity, or null when the account is unavailable.
   * @throws BadRequestException When the directory rejects the email.
   * @throws ServiceUnavailableException When configuration or the directory is unavailable.
   */
  async findByEmail(email: string): Promise<ChatRecipient | null> {
    const securityUrl = this.configService.get<string>('MS_SECURITY');
    const serviceToken = this.configService.get<string>(
      'MS_SECURITY_CHAT_LOOKUP_TOKEN',
    );
    if (!securityUrl || !serviceToken) {
      this.logger.error('Chat recipient directory configuration is incomplete');
      throw new ServiceUnavailableException(
        'Chat recipient directory is not configured',
      );
    }

    try {
      const response = await axios.post<unknown>(
        `${securityUrl.replace(/\/+$/, '')}/api/internal/users/lookup-by-email`,
        { email },
        {
          headers: { 'X-Service-Token': serviceToken },
          timeout: 5000,
        },
      );
      return this.parseRecipient(response.data);
    } catch (error: unknown) {
      if (!axios.isAxiosError(error)) throw error;

      const status = error.response?.status;
      if (status === 404) return null;
      if (status === 400) {
        throw new BadRequestException('Recipient email is invalid');
      }

      if (status === 401 || status === 403) {
        this.logger.error(
          'Chat recipient directory rejected service authentication',
        );
        throw new ServiceUnavailableException(
          'Chat recipient directory authentication failed',
        );
      }

      this.logger.error('Chat recipient directory request failed');
      throw new ServiceUnavailableException(
        'Chat recipient directory is unavailable',
      );
    }
  }

  /**
   * Validates the minimal response contract from the security service.
   *
   * @param response - Untrusted response body from the directory.
   * @returns A validated recipient identity.
   * @throws ServiceUnavailableException When the directory response is malformed.
   */
  private parseRecipient(response: unknown): ChatRecipient {
    if (
      typeof response !== 'object' ||
      response === null ||
      !('userId' in response) ||
      !('profileType' in response)
    ) {
      this.logger.error(
        'Chat recipient directory returned an invalid response',
      );
      throw new ServiceUnavailableException(
        'Chat recipient directory returned an invalid response',
      );
    }

    const { userId, profileType } = response;
    if (
      typeof userId !== 'number' ||
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      (profileType !== 'FAN' && profileType !== 'PLAYER')
    ) {
      this.logger.error(
        'Chat recipient directory returned an invalid response',
      );
      throw new ServiceUnavailableException(
        'Chat recipient directory returned an invalid response',
      );
    }

    return { userId, profileType };
  }
}
