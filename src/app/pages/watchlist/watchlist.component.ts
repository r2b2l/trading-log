import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { liveQuery } from 'dexie';

import { AppDatabase } from '../../services/app-database.service';
import {
  ScoredWatchlistItem,
  WatchlistItem,
  WatchlistStatus
} from '../../models/watchlist.model';

@Component({
  selector: 'app-watchlist',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './watchlist.component.html'
})
export class WatchlistComponent {
  private db = inject(AppDatabase);

  // Formulaire d'ajout rapide
  newPair = signal<string>('');
  newStatus = signal<WatchlistStatus>('pending');
  newEntry = signal<number | null>(null);
  newExit = signal<number | null>(null);
  newStop = signal<number | null>(null);
  newPrice = signal<number | null>(null);
  newNote = signal<string>('');

  // Filtres et tri
  selectedStatus = signal<WatchlistStatus | 'all'>('all');
  searchQuery = signal<string>('');
  sortByScore = signal<boolean>(true);

  // Volet latéral (Drawer)
  selectedItemId = signal<string | null>(null);
  drawerTab = signal<'chart' | 'news' | 'notes'>('chart');
  draftNote = signal<string>('');
  draftCatalyst = signal<boolean>(false);
  draftCurrentPrice = signal<number | null>(null);
  draftEntry = signal<number | null>(null);
  draftExit = signal<number | null>(null);
  draftStop = signal<number | null>(null);

  // Données Dexie en temps réel
private watchlist$ = liveQuery(() => this.db.watchlist.toArray());
items = toSignal<WatchlistItem[]>(this.watchlist$);

  scoredItems = computed<ScoredWatchlistItem[]>(() => {
    const list = this.items() ?? [];
    return list.map(item => this.computeMetrics(item));
  });

  // Liste filtrée et triée
  filteredItems = computed<ScoredWatchlistItem[]>(() => {
    const statusFilter = this.selectedStatus();
    const query = this.searchQuery().toLowerCase().trim();
    const byScore = this.sortByScore();

    const list = this.scoredItems().filter(item => {
      const matchStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchQuery =
        !query ||
        item.pair.toLowerCase().includes(query) ||
        (item.personalNote?.toLowerCase().includes(query) ?? false);
      return matchStatus && matchQuery;
    });

    if (byScore) {
      return [...list].sort((a, b) => b.hotScore - a.hotScore);
    }

    const order: Record<WatchlistStatus, number> = {
      active: 1,
      pending: 2,
      watching: 3,
      archived: 4
    };
    return [...list].sort((a, b) => order[a.status] - order[b.status]);
  });

  // Ticker actuellement ouvert dans le drawer
  selectedItem = computed<ScoredWatchlistItem | null>(() => {
    const id = this.selectedItemId();
    if (!id) return null;
    return this.scoredItems().find(i => i.id === id) ?? null;
  });

  constructor() {
    // Synchronise les champs d'édition du drawer quand on change de ticker
    effect(() => {
      const current = this.selectedItem();
      if (current) {
        this.draftNote.set(current.personalNote ?? '');
        this.draftCatalyst.set(Boolean(current.hasRecentCatalyst));
        this.draftCurrentPrice.set(current.currentPrice ?? null);
        this.draftEntry.set(current.entryTarget ?? null);
        this.draftExit.set(current.exitTarget ?? null);
        this.draftStop.set(current.stopLoss ?? null);
      }
    });
  }

  private computeMetrics(item: WatchlistItem): ScoredWatchlistItem {
    let score = 0;

    // 1. Statut (0-25)
    const statusPoints: Record<WatchlistStatus, number> = {
      active: 25,
      pending: 15,
      watching: 8,
      archived: 0
    };
    score += statusPoints[item.status];

    // 2. Proximité du prix d'entrée (0-35)
    let entryDistancePct: number | null = null;
    if (
      item.currentPrice != null &&
      item.entryTarget != null &&
      item.entryTarget > 0
    ) {
      const dist = Math.abs(item.currentPrice - item.entryTarget) / item.entryTarget * 100;
      entryDistancePct = Number(dist.toFixed(2));
      if (dist <= 1) score += 35;
      else if (dist <= 3) score += 25;
      else if (dist <= 7) score += 15;
      else if (dist <= 15) score += 6;
    }

    // 3. Risk / Reward (0-20)
    let rrRatio: number | null = null;
    if (
      item.entryTarget != null &&
      item.exitTarget != null &&
      item.stopLoss != null
    ) {
      const reward = Math.abs(item.exitTarget - item.entryTarget);
      const risk = Math.abs(item.entryTarget - item.stopLoss);
      if (risk > 0) {
        rrRatio = Number((reward / risk).toFixed(2));
        if (rrRatio >= 2.5) score += 20;
        else if (rrRatio >= 1.5) score += 12;
        else if (rrRatio >= 1) score += 6;
      }
    }

    // 4. Catalyseur / fraîcheur (0-20)
    if (item.hasRecentCatalyst) {
      score += 12;
    }
    if (item.noteUpdatedAt) {
      const ageHours = (Date.now() - new Date(item.noteUpdatedAt).getTime()) / (1000 * 60 * 60);
      if (ageHours <= 48) score += 8;
      else if (ageHours <= 168) score += 4;
    }

    return {
      ...item,
      hotScore: Math.min(100, Math.round(score)),
      rrRatio,
      entryDistancePct
    };
  }

  async addTicker(): Promise<void> {
    const pair = this.newPair().trim().toUpperCase();
    if (!pair) return;

    const now = new Date().toISOString();
    const noteText = this.newNote().trim();

    const newItem: WatchlistItem = {
      id: crypto.randomUUID(),
      pair,
      status: this.newStatus(),
      entryTarget: this.newEntry(),
      exitTarget: this.newExit(),
      stopLoss: this.newStop(),
      currentPrice: this.newPrice(),
      personalNote: noteText || undefined,
      noteUpdatedAt: noteText ? now : undefined,
      hasRecentCatalyst: false,
      updatedAt: now
    };

    await this.db.watchlist.add(newItem);

    this.newPair.set('');
    this.newEntry.set(null);
    this.newExit.set(null);
    this.newStop.set(null);
    this.newPrice.set(null);
    this.newNote.set('');
  }

  openDrawer(id: string): void {
    this.selectedItemId.set(id);
  }

  closeDrawer(): void {
    this.selectedItemId.set(null);
  }

  async saveDrawerChanges(): Promise<void> {
    const current = this.selectedItem();
    if (!current) return;

    const now = new Date().toISOString();
    const trimmedNote = this.draftNote().trim();
    const noteChanged = trimmedNote !== (current.personalNote ?? '').trim();

    await this.db.watchlist.update(current.id, {
      entryTarget: this.draftEntry(),
      exitTarget: this.draftExit(),
      stopLoss: this.draftStop(),
      currentPrice: this.draftCurrentPrice(),
      personalNote: trimmedNote || undefined,
      noteUpdatedAt: noteChanged && trimmedNote ? now : current.noteUpdatedAt,
      hasRecentCatalyst: this.draftCatalyst(),
      updatedAt: now
    });
  }

  async quickStatusChange(id: string, status: WatchlistStatus, event: Event): Promise<void> {
    event.stopPropagation();
    await this.db.watchlist.update(id, {
      status,
      updatedAt: new Date().toISOString()
    });
  }

  async deleteTicker(id: string, pair: string, event: Event): Promise<void> {
    event.stopPropagation();
    if (confirm(`Supprimer ${pair} de la watchlist ?`)) {
      if (this.selectedItemId() === id) {
        this.closeDrawer();
      }
      await this.db.watchlist.delete(id);
    }
  }

  // Liens externes pratiques pour le ticker sélectionné
  getTradingViewUrl(pair: string): string {
    const clean = pair.replace('/', '');
    return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(clean)}`;
  }

  getYahooFinanceUrl(pair: string): string {
    const clean = pair.replace('/', '-');
    return `https://finance.yahoo.com/quote/${encodeURIComponent(clean)}`;
  }

  getXSearchUrl(pair: string): string {
    return `https://x.com/search?q=${encodeURIComponent('$' + pair.split('/')[0])}&f=live`;
  }
}