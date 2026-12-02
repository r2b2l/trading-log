export type WatchlistStatus = 'active' | 'pending' | 'watching' | 'archived';

export interface WatchlistItem {
  id: string;
  pair: string;
  status: WatchlistStatus;
  entryTarget?: number | null;
  exitTarget?: number | null; // Objectif TP
  stopLoss?: number | null;   // Invalidation
  currentPrice?: number | null;
  personalNote?: string;
  noteUpdatedAt?: string;
  hasRecentCatalyst?: boolean;
  updatedAt: string;
}

export interface ScoredWatchlistItem extends WatchlistItem {
  hotScore: number;
  rrRatio: number | null;
  entryDistancePct: number | null;
}