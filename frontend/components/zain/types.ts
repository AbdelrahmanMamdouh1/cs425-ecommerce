// Types for Zain's pages and components (responses of cart-service and notification-service).

export interface CartItem {
  productId: string;
  name: string;
  price: number;
  image?: string;
  quantity: number;
}

export interface Cart {
  userId: string;
  items: CartItem[];
  subtotal: number;
  itemCount: number;
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  audience: 'user' | 'admin';
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface UnreadCount {
  count: number;
  latestId: string | null;
  serverTime: string;
}

export interface NotificationTypeInfo {
  code: string;
  description: string;
  audience: 'user' | 'admin';
}

export interface PopularProduct {
  productId: string;
  name: string;
  timesInCarts: number;
  totalQuantity: number;
}
