// Types for Ziad's pages and components (shapes returned by review-service and wishlist-service).

export type StarKey = '1' | '2' | '3' | '4' | '5';

export interface Review {
  id: string;
  productId: string;
  userId?: string; // not included in SSE events
  userName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ReviewSummary {
  productId: string;
  average: number;
  count: number;
  distribution: Record<StarKey, number>;
}

export interface TopRatedProduct {
  productId: string;
  name: string;
  image?: string;
  average: number;
  count: number;
}

export interface ReviewGuidelines {
  rules: string[];
  stars: Record<StarKey, string>;
}

export interface WishlistItem {
  productId: string;
  addedAt: string;
  name?: string;
  price?: number;
  image?: string;
  isActive?: boolean;
}

export interface Wishlist {
  userId: string;
  count: number;
  catalogAvailable: boolean;
  items: WishlistItem[];
}

/** data of the SSE event "review.created" */
export interface ReviewCreatedEvent {
  review: Review;
  summary: ReviewSummary;
}

/** data of the SSE event "review.deleted" */
export interface ReviewDeletedEvent {
  reviewId: string;
  summary: ReviewSummary;
}
