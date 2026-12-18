// Types for Reham's pages (Order + Payment services).
export type OrderStatus = 'PENDING_PAYMENT' | 'PAID' | 'PAYMENT_FAILED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Address {
  fullName: string;
  line1: string;
  city: string;
  country: string;
  phone: string;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface Order {
  id: string;
  userId: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  shippingAddress: Address;
  shippingMethod: string;
  paymentId?: string;
  shipmentId?: string;
  trackingNumber?: string;
  statusHistory: StatusHistoryEntry[];
  createdAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  currency: string;
  method: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  failureReason?: string;
  confirmedAt?: string;
}

export interface PaymentMethod {
  code: string;
  name: string;
  description?: string;
  available: boolean;
}

export interface TopProduct {
  productId: string;
  name: string;
  unitsSold: number;
  revenue: number;
}

export interface ShippingMethod {
  code: string;
  name: string;
  price: number;
  etaDays: number;
}

export interface CartView {
  items: OrderItem[];
  subtotal: number;
}

export interface WebhookDelivery {
  id: string;
  eventId: string;
  event: string;
  url: string;
  status: 'PENDING' | 'DELIVERED' | 'FAILED';
  attempts: number;
  lastStatusCode?: number;
  lastError?: string;
  nextRetryAt?: string;
  deliveredAt?: string;
  createdAt: string;
}

export interface WebhookSubscription {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  description?: string;
}

export const formatMoney = (n: number, currency = 'EGP') => `${n.toFixed(2)} ${currency}`;
export const formatDate = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB') : '—');
export const shortId = (id: string) => id.slice(-6).toUpperCase();
