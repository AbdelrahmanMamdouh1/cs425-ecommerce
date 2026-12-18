import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { NOTIFICATION_TYPE_SEED } from './constants/notification-types';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { Notification } from './schemas/notification.schema';
import { NotificationType } from './schemas/notification-type.schema';

/** A notification as returned by .lean() (plain object straight from MongoDB). */
type NotificationRecord = Notification & { _id: Types.ObjectId };

/** The JSON we send to the browser: "id" instead of "_id". */
export interface NotificationResponse {
  id: string;
  audience: string;
  userId?: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt?: Date;
}

// All business logic of the Notification Service (controllers only call these methods).
@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
    @InjectModel(NotificationType.name) private readonly types: Model<NotificationType>,
  ) {}

  /** Runs once when the service starts: makes sure the 7 notification types exist. */
  async onModuleInit(): Promise<void> {
    await this.seedTypes();
  }

  /** Upsert with $setOnInsert: inserts a type only if its code is missing, so restarting never duplicates. */
  async seedTypes(): Promise<void> {
    await Promise.all(
      NOTIFICATION_TYPE_SEED.map((t) =>
        this.types.updateOne({ code: t.code }, { $setOnInsert: t }, { upsert: true }),
      ),
    );
    this.logger.log(`Notification types ready (${NOTIFICATION_TYPE_SEED.length})`);
  }

  /** Contract C12: called by other services. Returns only the new id. */
  async create(dto: CreateNotificationDto): Promise<{ id: string }> {
    const doc = await this.notifications.create({
      audience: dto.audience,
      // admin notifications are for every admin, so they never keep a userId
      userId: dto.audience === 'user' ? dto.userId : undefined,
      type: dto.type,
      title: dto.title,
      message: dto.message,
      link: dto.link,
    });
    return { id: String(doc._id) };
  }

  /** GET /notifications: my notifications, newest first, paginated. */
  async findForUser(user: JwtPayload, query: ListNotificationsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<Notification> = { ...this.visibleTo(user) };
    if (query.unreadOnly) filter.read = false;

    const [items, total] = await Promise.all([
      this.notifications
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean<NotificationRecord[]>(),
      this.notifications.countDocuments(filter),
    ]);
    return { items: items.map((n) => this.toResponse(n)), total, page, limit };
  }

  /** GET /notifications/unread-count: the tiny request the bell sends every 10 s (short polling). */
  async unreadCount(user: JwtPayload): Promise<{ count: number; latestId: string | null; serverTime: string }> {
    const filter: FilterQuery<Notification> = { ...this.visibleTo(user), read: false };
    const [count, latest] = await Promise.all([
      this.notifications.countDocuments(filter),
      this.notifications.findOne(filter).sort({ createdAt: -1, _id: -1 }).select('_id').lean<{ _id: Types.ObjectId }>(),
    ]);
    return { count, latestId: latest ? String(latest._id) : null, serverTime: new Date().toISOString() };
  }

  /** PATCH /notifications/:id/read. Someone else's notification → 404 (we don't reveal that it exists). */
  async markRead(user: JwtPayload, id: string): Promise<NotificationResponse> {
    const updated = await this.notifications
      .findOneAndUpdate({ _id: id, ...this.visibleTo(user) }, { $set: { read: true } }, { new: true })
      .lean<NotificationRecord>();
    if (!updated) throw new NotFoundException('Notification not found');
    return this.toResponse(updated);
  }

  /** PATCH /notifications/read-all */
  async markAllRead(user: JwtPayload): Promise<{ updated: number }> {
    const result = await this.notifications.updateMany(
      { ...this.visibleTo(user), read: false },
      { $set: { read: true } },
    );
    return { updated: result.modifiedCount };
  }

  /** GET /notifications/types (public, used by the SSG page). */
  async listTypes(): Promise<{ code: string; description: string; audience: string }[]> {
    const types = await this.types.find().sort({ code: 1 }).lean<NotificationType[]>();
    return types.map((t) => ({ code: t.code, description: t.description, audience: t.audience }));
  }

  /**
   * VISIBILITY RULE (used by every user query):
   * - a customer sees only { audience: 'user', userId: <their id> }
   * - an admin sees that OR every { audience: 'admin' } notification.
   */
  private visibleTo(user: JwtPayload): FilterQuery<Notification> {
    const own: FilterQuery<Notification> = { audience: 'user', userId: user.sub };
    return user.role === 'admin' ? { $or: [own, { audience: 'admin' }] } : own;
  }

  private toResponse(n: NotificationRecord): NotificationResponse {
    return {
      id: String(n._id),
      audience: n.audience,
      userId: n.userId,
      type: n.type,
      title: n.title,
      message: n.message,
      link: n.link,
      read: n.read,
      createdAt: n.createdAt,
    };
  }
}
