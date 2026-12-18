import { IsIn, IsNotEmpty, IsOptional, IsString, Length, Matches, ValidateIf } from 'class-validator';
import { AUDIENCES, Audience, NOTIFICATION_TYPES, NotificationTypeCode } from '../constants/notification-types';

// Body of POST /internal/notifications (contract C12), sent by Order, Shipping, Inventory and Chat.
export class CreateNotificationDto {
  @IsIn(AUDIENCES)
  audience: Audience;

  // Only checked when the notification is for one user. For admin notifications it is ignored.
  @ValidateIf((o: CreateNotificationDto) => o.audience === 'user')
  @IsString()
  @IsNotEmpty()
  userId?: string;

  @IsIn(NOTIFICATION_TYPES)
  type: NotificationTypeCode;

  @IsString()
  @Length(3, 100)
  title: string;

  @IsString()
  @Length(1, 500)
  message: string;

  // A relative URL inside the shop, e.g. "/orders/665f..."
  @IsOptional()
  @IsString()
  @Matches(/^\//, { message: 'link must be a relative URL starting with /' })
  link?: string;
}
