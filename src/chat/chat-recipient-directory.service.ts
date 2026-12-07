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
  name: string;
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
    const { securityUrl, serviceToken } = this.getConfiguration();

    try {
      const response = await axios.post<unknown>(
        `${securityUrl}/api/internal/users/lookup-by-email`,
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

      this.throwDirectoryRequestError(status);
    }
  }

  /**
   * Looks up display names for eligible chat participants in bounded batches.
   *
   * @param userIds - Security-service account IDs to resolve.
   * @returns A map of account IDs to display names.
   */
  async findNamesByUserIds(userIds: string[]): Promise<Map<string, string>> {
    if (userIds.length === 0) return new Map();

    const numericUserIds = [...new Set(userIds.map(Number))];
    if (
      numericUserIds.some(
        (userId) => !Number.isSafeInteger(userId) || userId <= 0,
      )
    ) {
      throw new ServiceUnavailableException(
        'Chat recipient directory received invalid user IDs',
      );
    }

    const { securityUrl, serviceToken } = this.getConfiguration();
    const names = new Map<string, string>();
    for (let offset = 0; offset < numericUserIds.length; offset += 100) {
      const userIdsBatch = numericUserIds.slice(offset, offset + 100);
      const batchNames = await this.requestNamesByIds(
        securityUrl,
        serviceToken,
        userIdsBatch,
      );
      for (const [userId, name] of batchNames) {
        names.set(userId, name);
      }
    }
    return names;
  }

  private getConfiguration(): {
    securityUrl: string;
    serviceToken: string;
  } {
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
    return {
      securityUrl: securityUrl.replace(/\/+$/, ''),
      serviceToken,
    };
  }

  private async requestNamesByIds(
    securityUrl: string,
    serviceToken: string,
    userIds: number[],
  ): Promise<Map<string, string>> {
    try {
      const response = await axios.post<unknown>(
        `${securityUrl}/api/internal/users/lookup-by-ids`,
        { userIds },
        {
          headers: { 'X-Service-Token': serviceToken },
          timeout: 5000,
        },
      );
      return this.parseNames(response.data);
    } catch (error: unknown) {
      if (!axios.isAxiosError(error)) throw error;
      this.throwDirectoryRequestError(error.response?.status);
    }
  }

  private throwDirectoryRequestError(status?: number): never {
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
      !('profileType' in response) ||
      !('name' in response)
    ) {
      this.throwInvalidDirectoryResponse();
    }

    const { userId, profileType, name } = response;
    if (
      typeof userId !== 'number' ||
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      (profileType !== 'FAN' && profileType !== 'PLAYER') ||
      typeof name !== 'string' ||
      !name.trim()
    ) {
      this.throwInvalidDirectoryResponse();
    }

    return { userId, profileType, name: name.trim() };
  }

  private parseNames(response: unknown): Map<string, string> {
    if (!Array.isArray(response)) {
      this.throwInvalidDirectoryResponse();
    }

    const names = new Map<string, string>();
    for (const value of response as unknown[]) {
      if (
        typeof value !== 'object' ||
        value === null ||
        !('userId' in value) ||
        !('name' in value)
      ) {
        this.throwInvalidDirectoryResponse();
      }

      const { userId, name } = value;
      if (
        typeof userId !== 'number' ||
        !Number.isSafeInteger(userId) ||
        userId <= 0 ||
        typeof name !== 'string' ||
        !name.trim()
      ) {
        this.throwInvalidDirectoryResponse();
      }
      names.set(String(userId), name.trim());
    }
    return names;
  }

  private throwInvalidDirectoryResponse(): never {
    this.logger.error('Chat recipient directory returned an invalid response');
    throw new ServiceUnavailableException(
      'Chat recipient directory returned an invalid response',
    );
  }
}
