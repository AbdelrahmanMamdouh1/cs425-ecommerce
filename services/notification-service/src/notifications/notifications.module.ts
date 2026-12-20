import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InternalNotificationsController } from './internal-notifications.controller';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { Notification, NotificationSchema } from './schemas/notification.schema';
import { NotificationType, NotificationTypeSchema } from './schemas/notification-type.schema';

// Groups everything of the "notifications" feature: its 2 collections, 2 controllers and the service.
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
      { name: NotificationType.name, schema: NotificationTypeSchema },
    ]),
  ],
  controllers: [NotificationsController, InternalNotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
