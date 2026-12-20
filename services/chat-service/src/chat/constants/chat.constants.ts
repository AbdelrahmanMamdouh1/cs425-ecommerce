export enum ConversationStatus {
  OPEN = 'OPEN', // waiting for an agent
  ASSIGNED = 'ASSIGNED', // an agent joined
  CLOSED = 'CLOSED', // finished: no more messages
}
export const CONVERSATION_STATUSES = Object.values(ConversationStatus) as ConversationStatus[];

export type SenderRole = 'customer' | 'agent';

// Help topics, seeded at start-up and shown on the ISR page /support.
export const DEFAULT_TOPICS = [
  {
    code: 'ORDER_ISSUE',
    title: 'Problem with an order',
    description: 'Wrong or missing items, changing or cancelling an order, or an order that seems stuck.',
  },
  {
    code: 'PAYMENT',
    title: 'Payments and refunds',
    description: 'A failed or double payment, refund status, or questions about the amount you were charged.',
  },
  {
    code: 'SHIPPING',
    title: 'Shipping and delivery',
    description: 'Where your parcel is, delivery times, changing the address, or a tracking number that does not update.',
  },
  {
    code: 'RETURNS',
    title: 'Returns and exchanges',
    description: 'How to return an item, exchange a size or colour, and how long a return takes.',
  },
  {
    code: 'OTHER',
    title: 'Something else',
    description: 'Account questions, product advice, feedback, or anything that does not fit the other topics.',
  },
];
export const TOPIC_CODES = DEFAULT_TOPICS.map((t) => t.code);

// Socket.IO room names
export const AGENTS_ROOM = 'agents';
export const conversationRoom = (conversationId: string) => `conv:${conversationId}`;

export const MAX_MESSAGE_LENGTH = 1000;
