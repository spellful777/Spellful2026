import { createContext } from 'react';

export type FeedQuote = { post: number; reply?: number };
export const FeedQuoteContext = createContext<((quote: FeedQuote) => void) | null>(null);
