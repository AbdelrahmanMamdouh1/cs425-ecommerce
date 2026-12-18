import { Controller, Get, Param, Patch, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { NotificationsService } from './notifications.service';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

// Public API used by the frontend through the gateway (/api/notifications/...).
@Controller('notifications')
@UseInterceptors(LoggingInterceptor)
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  // GET /notifications/types — public (no login): feeds the SSG help page.
  @Get('types')
  types() {
    return this.service.listTypes();
  }

  // GET /notifications?page=1&limit=20&unreadOnly=false
  @Get()
  @UseGuards(JwtAuthGuard)
  list(@CurrentUser() user: JwtPayload, @Query() query: ListNotificationsQueryDto) {
    return this.service.findForUser(user, query);
  }

  // GET /notifications/unread-count — polled every 10 s by the NotificationBell (short polling).
  @Get('unread-count')
  @UseGuards(JwtAuthGuard)
  unreadCount(@CurrentUser() user: JwtPayload) {
    return this.service.unreadCount(user);
  }

  // PATCH /notifications/read-all — declared BEFORE ':id/read' so "read-all" is not taken as an id.
  @Patch('read-all')
  @UseGuards(JwtAuthGuard)
  markAllRead(@CurrentUser() user: JwtPayload) {
    return this.service.markAllRead(user);
  }

  // PATCH /notifications/:id/read — ParseObjectIdPipe turns a bad id into 400.
  @Patch(':id/read')
  @UseGuards(JwtAuthGuard)
  markRead(@CurrentUser() user: JwtPayload, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.markRead(user, id);
  }
}
