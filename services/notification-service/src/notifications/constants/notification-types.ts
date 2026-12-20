// The only allowed notification "type" values (contract C12) and the seed data for the
// notification_types collection (shown on the SSG page /notification-types).

export const NOTIFICATION_TYPES = [
  'ORDER_CREATED',
  'ORDER_PAID',
  'ORDER_PAYMENT_FAILED',
  'ORDER_CANCELLED',
  'SHIPMENT_UPDATED',
  'LOW_STOCK',
  'SUPPORT_REPLY',
] as const;
export type NotificationTypeCode = (typeof NOTIFICATION_TYPES)[number];

/** Who can see a notification: one user, or every admin. */
export const AUDIENCES = ['user', 'admin'] as const;
export type Audience = (typeof AUDIENCES)[number];

export interface NotificationTypeSeed {
  code: NotificationTypeCode;
  description: string;
  audience: Audience;
}

/** Seeded once in NotificationsService.onModuleInit() (upsert + $setOnInsert = no duplicates). */
export const NOTIFICATION_TYPE_SEED: NotificationTypeSeed[] = [
  { code: 'ORDER_CREATED', description: 'Sent when you place a new order.', audience: 'user' },
  { code: 'ORDER_PAID', description: 'Sent when a payment for your order succeeds.', audience: 'user' },
  { code: 'ORDER_PAYMENT_FAILED', description: 'Sent when a payment for your order fails.', audience: 'user' },
  { code: 'ORDER_CANCELLED', description: 'Sent when your order is cancelled.', audience: 'user' },
  { code: 'SHIPMENT_UPDATED', description: 'Sent when the status of your shipment changes.', audience: 'user' },
  { code: 'LOW_STOCK', description: 'Sent to admins when a product is running low on stock.', audience: 'admin' },
  { code: 'SUPPORT_REPLY', description: 'Sent when a support agent replies to your conversation.', audience: 'user' },
];
