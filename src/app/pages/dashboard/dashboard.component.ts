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
  trades = signal<Trade[]>([]); // Utiliser liveQuery pour obtenir les trades en on-time
  celiItems = signal<{ year: number; amount: number }[]>([]);
  isIncognito = signal<boolean>(false);
  
  // Calcul dynamique du PnL global
  totalPnl = computed(() => {
    return this.trades().reduce((acc, trade) => acc + (trade.pnl ?? 0), 0);
  });
  
  private closedTrades = computed(() => {
    return this.trades().filter(t => t.pnl !== undefined && t.pnl !== null);
  });

  private openTrades = computed(() => {
    return this.trades().filter(t => t.pnl === undefined || t.pnl === null);
  });

  // Calcul du taux de réussite (Win Rate) en %
  winRate = computed<number>(() => {
    const closedTrades = this.closedTrades();
    if (closedTrades.length === 0) return 0;

    const winningTrades = closedTrades.filter(t => (t.pnl ?? 0) > 0);
    return Math.round((winningTrades.length / closedTrades.length) * 100);
  });

  // Calcul du nombre de trades gagnants et perdants
  winningTradesCount = computed<number>(() => {
    return this.trades().filter(t => (t.pnl ?? 0) > 0).length;
  });

  // Calcul du nombre de trades perdants
  losingTradesCount = computed<number>(() => {
    return this.trades().filter(t => (t.pnl ?? 0) < 0).length;
  });

  // Calcul du montant total accumulé dans le CELI (somme des montants pour chaque année)
  celiTotalAmount = computed(() =>
  (this.celiItems() ?? []).reduce((sum, item) => sum + item.amount, 0)
  );

  // Calcul du montant restant disponible dans le CELI (CELI total - somme des montants investis dans les trades ouverts)
  celiRemainingAmount = computed(() => {
    const totalInvestedInOpenTrades = this.openTrades().reduce((sum, trade) => sum + (trade.entryPrice ?? 0), 0);
    return this.celiTotalAmount() - totalInvestedInOpenTrades;
  });

  // Calcul du Profit Factor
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

  // Les 5 derniers trades enregistrés (triés par date décroissante)
  recentTrades = computed<Trade[]>(() => {
    return [...this.trades()]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5);
  });

  async ngOnInit(): Promise<void> {
    await this.loadTrades();
    await this.loadCeliSettings();
  }

  // Méthode pour charger ou rafraîchir les données depuis Dexie
  async loadTrades(): Promise<void> {
    try {
      const data = await this.db.getTrades();
      this.trades.set(data);
    } catch (error) {
      console.error('Erreur lors du chargement des trades :', error);
    }
  }

  // Méthode pour charger ou rafraîchir les paramètres CELI
  async loadCeliSettings(): Promise<void> {
    try {
      const rows = await this.db.getCeliSettings();
      console.log('CELI settings loaded:', rows);
      this.celiItems.set(rows);
    } catch (error) {
      console.error('Erreur lors du chargement des paramètres CELI :', error);
    }
  }

  toggleIncognito(): void {
    this.isIncognito.update(v => !v);
  }
}