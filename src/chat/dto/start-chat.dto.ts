import { Transform } from 'class-transformer';
import { IsEmail, MaxLength } from 'class-validator';

/**
 * Request data for starting or retrieving a conversation by recipient email.
 */
export class StartChatDto {
  /**
   * Email address of an eligible FAN or PLAYER account.
   */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail()
  @MaxLength(254)
  recipientEmail!: string;
}
