import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppDatabase } from '../../services/app-database.service';
import { Trade } from '../../models/trade.model';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit {
  private db = inject(AppDatabase);
  
  // Signals
  // Using signals to manage state and reactivity in the component
  trades = signal<Trade[]>([]);
  celiItems = signal<{ year: number; amount: number }[]>([]);
  isIncognito = signal<boolean>(false);
  
  // Dynamic computed properties based on the trades signal
  private closedTrades = computed(() => {
    return this.trades().filter(t => t.pnl !== undefined && t.pnl !== null);
  });

  private openTrades = computed(() => {
    return this.trades().filter(t => t.pnl === undefined || t.pnl === null);
  });

  totalPnl = computed(() => {
    return this.trades().reduce((acc, trade) => acc + (trade.pnl ?? 0), 0);
  });

  winRate = computed<number>(() => {
    const closedTrades = this.closedTrades();
    if (closedTrades.length === 0) return 0;

    const winningTrades = closedTrades.filter(t => (t.pnl ?? 0) > 0);
    return Math.round((winningTrades.length / closedTrades.length) * 100);
  });

  winningTradesCount = computed<number>(() => {
    return this.trades().filter(t => (t.pnl ?? 0) > 0).length;
  });

  losingTradesCount = computed<number>(() => {
    return this.trades().filter(t => (t.pnl ?? 0) < 0).length;
  });

  profitFactor = computed<number>(() => {
    const closedTrades = this.closedTrades();
    if (closedTrades.length === 0) return 0;

    const totalProfit = closedTrades
      .filter(t => (t.pnl ?? 0) > 0)
      .reduce((acc, trade) => acc + (trade.pnl ?? 0), 0);

    const totalLoss = closedTrades
      .filter(t => (t.pnl ?? 0) < 0)
      .reduce((acc, trade) => acc + Math.abs(trade.pnl ?? 0), 0);

    return totalLoss === 0 ? Infinity : totalProfit / totalLoss;
  });

  // Last 5 trades
  recentTrades = computed<Trade[]>(() => {
    return [...this.trades()]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5);
  });

  // Dynamic computed properties based on the celiItems signal
  celiTotalAmount = computed(() =>
  (this.celiItems() ?? []).reduce((sum, item) => sum + item.amount, 0)
  );

  celiRemainingAmount = computed(() => {
    const totalInvestedInOpenTrades = this.openTrades().reduce((sum, trade) => sum + (trade.entryPrice ?? 0), 0);
    return this.celiTotalAmount() - totalInvestedInOpenTrades;
  });

  /**
   * Lifecycle hook called after the component is initialized
   * Fetch displayable data from the database 
   */
  async ngOnInit(): Promise<void> {
    await this.loadTrades();
    await this.loadCeliSettings();
  }

  /**
   * Fetches trades from the database and updates the trades signal
   * @returns A promise that resolves when the trades have been loaded and the signal updated
   */
  async loadTrades(): Promise<void> {
    try {
      const data = await this.db.getTrades();
      this.trades.set(data);
    } catch (error) {
      console.error('Erreur lors du chargement des trades :', error);
    }
  }

  /**
   * Fetches CELI settings from the database and updates the celiItems signal
   * @returns A promise that resolves when the settings have been loaded and the signal updated
   */
  async loadCeliSettings(): Promise<void> {
    try {
      const rows = await this.db.getCeliSettings();
      console.log('CELI settings loaded:', rows);
      this.celiItems.set(rows);
    } catch (error) {
      console.error('Erreur lors du chargement des paramètres CELI :', error);
    }
  }


  /**
   * Toggles the incognito mode state
   */
  toggleIncognito(): void {
    this.isIncognito.update(v => !v);
  }
}