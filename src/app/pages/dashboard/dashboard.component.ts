import {
  AfterContentChecked,
  AfterContentInit,
  AfterViewChecked,
  AfterViewInit,
  Component,
  computed,
  ContentChild,
  DoCheck,
  ElementRef,
  inject,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  signal,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { AppDatabase } from '../../services/app-database.service';
import { Trade } from '../../models/trade.model';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnChanges,
    OnInit,
    DoCheck,
    AfterContentInit,
    AfterContentChecked,
    AfterViewInit,
    AfterViewChecked,
    OnDestroy {
  private db = inject(AppDatabase);
  private readonly platformId = inject(PLATFORM_ID);

  /** Properties for lifecycle hooks */
  // Références pour Content et View hooks
  @ContentChild('dashboardBanner') projectedBanner?: ElementRef<HTMLElement>;
  @ViewChild('equityChartContainer') equityChartContainer?: ElementRef<HTMLDivElement>;
  // État interne pour le suivi léger et le nettoyage des ressources
  private previousTradesLength = 0;
  private lastKnownChartWidth = 0;
  private resizeObserver: ResizeObserver | null = null;
  private visibilityListener: (() => void) | null = null;
  chartWidth = signal<number>(0);
  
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
   * 1. Réagit aux changements des propriétés @Input() avant ngOnInit et à chaque mise à jour
   */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['displayCurrency'] && !changes['displayCurrency'].firstChange) {
      const { previousValue, currentValue } = changes['displayCurrency'];
      console.log(`[ngOnChanges] Devise : ${previousValue} -> ${currentValue}`);
    }
  }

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

  /**
   * Lifecycle hook called during every change detection cycle to check for changes in the trades signal length
   * @returns void
   */
  ngDoCheck(): void {
    const currentLength = this.trades().length;
    if (currentLength !== this.previousTradesLength) {
      this.previousTradesLength = currentLength;
    }
  }

  /**
   * Lifecycle hook called after the component's content has been fully initialized. Sets a data attribute on the projected banner to indicate readiness.
   * @returns void
   */
  ngAfterContentInit(): void {
    if (this.projectedBanner) {
      this.projectedBanner.nativeElement.dataset['ready'] = 'true';
    }
  }

  /**
   * Lifecycle hook called after every check of the component's content. This is a good place to perform any additional checks or updates based on the content.
   * @returns void
   */
  ngAfterContentChecked(): void {
    // Pas de logique lourde : appelé à chaque cycle de change detection
  }

  /**
   * Lifecycle hook called after the component's view and its children have been initialized.
   * @returns void
   */
  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId) || !this.equityChartContainer) {
      return;
    }

    const container = this.equityChartContainer.nativeElement;
    this.resizeObserver = new ResizeObserver(entries => {
      const width = Math.round(entries[0]?.contentRect.width ?? 0);
      if (width > 0) {
        this.chartWidth.set(width);
      }
    });
    this.resizeObserver.observe(container);
  }

  /**
   * Lifecycle hook called after every check of the component's view. This is a good place to perform any additional checks or updates based on the view.
   * @returns void
   */
  ngAfterViewChecked(): void {
    if (!isPlatformBrowser(this.platformId) || !this.equityChartContainer) {
      return;
    }

    const currentWidth = this.equityChartContainer.nativeElement.clientWidth;
    if (currentWidth !== this.lastKnownChartWidth) {
      this.lastKnownChartWidth = currentWidth;
    }
  }

  /**
   * Lifecycle hook called when the component is being destroyed. Cleans up observers and event listeners.
   * @returns void
   */
  ngOnDestroy(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.visibilityListener && isPlatformBrowser(this.platformId)) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
  }
}