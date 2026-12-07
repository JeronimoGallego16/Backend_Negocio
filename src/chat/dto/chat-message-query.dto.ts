import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * Pagination options for retrieving conversation history.
 */
export class ChatMessageQueryDto {
  /**
   * Maximum number of messages to return, from 1 through 100.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;

  /**
   * Optional cursor that returns only messages with lower message IDs.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  beforeMessageId?: number;
}
