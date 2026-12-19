// The review rules and the meaning of each star. A constant (not stored in the database), because it only
// changes when the code changes. Served by GET /reviews/guidelines and shown on the SSG page /review-guidelines.

export interface ReviewGuidelines {
  rules: string[];
  stars: Record<'1' | '2' | '3' | '4' | '5', string>;
}

export const REVIEW_GUIDELINES: ReviewGuidelines = {
  rules: [
    'Be honest and specific: describe what you liked and what you did not.',
    'Review the product, not the delivery or the seller (use the order page for those).',
    'Keep it respectful: no insults, hate speech or personal information.',
    'One review per product: you can delete yours and write a new one.',
    'No links, advertising or reviews written in exchange for a reward.',
  ],
  stars: {
    '1': 'Very poor',
    '2': 'Poor',
    '3': 'Average',
    '4': 'Good',
    '5': 'Excellent',
  },
};

/** Allowed star values (used by the DTO, the pipe and the summary). */
export const MIN_RATING = 1;
export const MAX_RATING = 5;
