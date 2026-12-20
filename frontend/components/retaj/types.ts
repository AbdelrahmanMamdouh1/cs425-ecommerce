// Types for Retaj's pages (shipping-service and chat-service responses).

export type ConversationStatus = 'OPEN' | 'ASSIGNED' | 'CLOSED';

export interface Conversation {
  id: string;
  customerId: string;
  customerName: string;
  agentId?: string;
  agentName?: string;
  topicCode: string;
  subject: string;
  order?: { orderId: string; status: string; total: number };
  status: ConversationStatus;
  lastMessageAt: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: 'customer' | 'agent';
  text: string;
  createdAt: string;
}

export interface Topic {
  code: string;
  title: string;
  description: string;
}

export interface ShippingMethod {
  code: string;
  name: string;
  price: number;
  etaDays: number;
}

export type ShipmentStatus = 'CREATED' | 'PACKED' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED';

export interface TrackingInfo {
  trackingNumber: string;
  status: ShipmentStatus;
  methodCode: string;
  estimatedDelivery: string;
  events: { status: ShipmentStatus; note: string; at: string }[];
}

export const SHIPMENT_STEPS: ShipmentStatus[] = ['CREATED', 'PACKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export const pretty = (value: string) =>
  value.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
