/**
 * "What users say" on the landing page. Only real reviews from real users, quoted with their
 * permission. Feedback approved in the admin dashboard is added after these. With none of
 * either, the section and its navbar link are hidden.
 *
 * Example:
 *   { name: "Asha", quote: "The depth effect feels real.", rating: 5 },
 */
export type Review = { name: string; quote: string; rating: 1 | 2 | 3 | 4 | 5 };

export const REVIEWS: Review[] = [];
