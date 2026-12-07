import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import axios from 'axios';
import { ChatRecipientDirectory } from './chat-recipient-directory.service';

describe('ChatRecipientDirectory', () => {
  const configService = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        MS_SECURITY: 'http://security.internal/',
        MS_SECURITY_CHAT_LOOKUP_TOKEN: 'test-only-service-token',
      };
      return values[key];
    }),
  };
  const directory = new ChatRecipientDirectory(
    configService as unknown as ConfigService,
  );

  afterEach(() => jest.restoreAllMocks());

  it('uses the dedicated service token and validates the recipient response', async () => {
    const request = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { userId: 42, profileType: 'PLAYER', name: 'Player Name' },
    } as never);

    await expect(directory.findByEmail('player@example.com')).resolves.toEqual({
      userId: 42,
      profileType: 'PLAYER',
      name: 'Player Name',
    });
    expect(request).toHaveBeenCalledWith(
      'http://security.internal/api/internal/users/lookup-by-email',
      { email: 'player@example.com' },
      expect.objectContaining({
        headers: { 'X-Service-Token': 'test-only-service-token' },
      }),
    );
  });

  it('resolves display names for a batch of chat participants', async () => {
    const request = jest.spyOn(axios, 'post').mockResolvedValue({
      data: [{ userId: 42, name: 'Player Name' }],
    } as never);

    await expect(
      directory.findNamesByUserIds(['42', '17', '42']),
    ).resolves.toEqual(new Map([['42', 'Player Name']]));
    expect(request).toHaveBeenCalledWith(
      'http://security.internal/api/internal/users/lookup-by-ids',
      { userIds: [42, 17] },
      expect.objectContaining({
        headers: { 'X-Service-Token': 'test-only-service-token' },
      }),
    );
  });

  it('splits large name lookups into API-sized batches', async () => {
    const request = jest.spyOn(axios, 'post').mockResolvedValue({
      data: [],
    } as never);

    await directory.findNamesByUserIds(
      Array.from({ length: 101 }, (_, index) => String(index + 1)),
    );

    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0]?.[1]).toEqual({
      userIds: Array.from({ length: 100 }, (_, index) => index + 1),
    });
    expect(request.mock.calls[1]?.[1]).toEqual({ userIds: [101] });
  });

  it('returns unavailable for a directory 404 without exposing the email', async () => {
    const notFound = Object.assign(new Error('not found'), {
      isAxiosError: true,
      response: { status: 404 },
    });
    jest.spyOn(axios, 'post').mockRejectedValue(notFound);

    await expect(
      directory.findByEmail('unknown@example.com'),
    ).resolves.toBeNull();
  });

  it('fails closed when the directory returns an invalid identity', async () => {
    const errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    jest.spyOn(axios, 'post').mockResolvedValue({
      data: { userId: Number.MAX_SAFE_INTEGER + 1, profileType: 'ADMIN' },
    } as never);

    await expect(
      directory.findByEmail('player@example.com'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(errorLog).toHaveBeenCalledWith(
      'Chat recipient directory returned an invalid response',
    );
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(
      'player@example.com',
    );
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(
      'test-only-service-token',
    );
  });
});
