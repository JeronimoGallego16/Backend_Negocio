/**
 * Supported match-domain notification event types.
 */
export enum MatchNotificationEventType {
  MATCH_CREATED = 'MATCH_CREATED',
  ANNOTATION_REGISTERED = 'ANNOTATION_REGISTERED',
  MATCH_RESULT_REGISTERED = 'MATCH_RESULT_REGISTERED',
  MATCH_TICKET_HOLDERS = 'MATCH_TICKET_HOLDERS',
}

/**
 * Dispatch payload sent to the security notification orchestration endpoint.
 */
export class MatchNotificationDispatchDto {
  eventType!: MatchNotificationEventType;
  matchId!: number;
  recipientUserIds!: number[];
  context!: Record<string, unknown>;
}

/**
 * Response payload for internal notification audience queries.
 */
export class NotificationAudienceResponseDto {
  eventType!: MatchNotificationEventType;
  matchId!: number;
  recipientUserIds!: number[];
}
