import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { liveQuery } from 'dexie';

import { AppDatabase } from '../../services/app-database.service';
import { Trade, TradeMode } from '../../models/trade.model';
import { RouterLink } from '@angular/router';

// Définition du type pour le filtre de statut des trades
type TradeStatusFilter = 'all' | 'winning' | 'losing' | 'ongoing';
export type SortColumn = 'date' | 'pair' | 'mode' | 'entryPrice' | 'exitPrice' | 'pnl';
export type SortDirection = 'asc' | 'desc';

@Component({
  selector: 'app-trades-list',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './trades-list.component.html'
})
export class TradesListComponent {
  private db = inject(AppDatabase);

  /** Signals */
  selectedMode = signal<TradeMode | 'all'>('all');
  selectedStatus = signal<TradeStatusFilter>('all');
  searchQuery = signal<string>('');

  // Sort state (default: most recent date first)
  sortColumn = signal<SortColumn>('date');
  sortDirection = signal<SortDirection>('desc');

  // Get the trades from the database using liveQuery and convert to a signal
  private rawTrades$ = liveQuery(() => this.db.trades.orderBy('date').reverse().toArray());
  trades = toSignal<Trade[]>(this.rawTrades$);

  /** Computed dynamic values */
  // Filters the trades based on the selected mode, status, and search query
  filteredTrades = computed(() => {
    const list = this.trades() ?? [];
    const mode = this.selectedMode();
    const status = this.selectedStatus();
    const query = this.searchQuery().toLowerCase().trim();

    return list.filter((trade: Trade) => {
      // 1. filter by mode (paper, live, all)
      const matchMode = mode === 'all' || trade.mode === mode;
      
      // 2. filter by search query (pair)
      const matchQuery = !query || trade.pair.toLowerCase().includes(query);

      // 3. filter by status (Winning, Losing, Ongoing)
      let matchStatus = true;
      const pnl = trade.pnl;
      const isClosed = pnl !== undefined && pnl !== null;

      if (status === 'winning') {
        matchStatus = isClosed && pnl > 0;
      } else if (status === 'losing') {
        matchStatus = isClosed && pnl < 0;
      } else if (status === 'ongoing') {
        matchStatus = !isClosed;
      }

      return matchMode && matchQuery && matchStatus;
    });
  });

  // Sorts the filtered trades based on the selected column and direction
  sortedTrades = computed(() => {
    const list = [...this.filteredTrades()];
    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;

    return list.sort((a, b) => {
      switch (col) {
        case 'date':
          return (new Date(a.date).getTime() - new Date(b.date).getTime()) * dir;

        case 'pair':
        case 'mode':
          return a[col].localeCompare(b[col]) * dir;

        case 'entryPrice':
          return (a.entryPrice - b.entryPrice) * dir;

        case 'exitPrice':
        case 'pnl': {
          // Place toujours les trades "En cours" (null/undefined) à la fin du tableau
          const valA = a[col];
          const valB = b[col];
          if (valA == null && valB == null) return 0;
          if (valA == null) return 1;
          if (valB == null) return -1;
          return (valA - valB) * dir;
        }

        default:
          return 0;
      }
    });
  });

  /**
   * Toggles the sort direction for a given column.
   * @param column 
   */
  toggleSort(column: SortColumn): void {
    console.log(`Tri par colonne : ${column}`);
    if (this.sortColumn() === column) {
      this.sortDirection.update(dir => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortColumn.set(column);
      // Tri décroissant par défaut pour les montants et dates, croissant pour le texte
      this.sortDirection.set(column === 'pair' || column === 'mode' ? 'asc' : 'desc');
    }
  }

  /**
   * Deletes a trade from the database after user confirmation.
   * @param id 
   * @returns 
   */
  async deleteTrade(id?: string) {
    if (!id) return;
    if (confirm('Es-tu sûr de vouloir supprimer ce trade ?')) {
      await this.db.trades.delete(id);
    }
  }
}