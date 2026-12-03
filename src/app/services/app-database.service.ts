import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import Dexie, { Table } from 'dexie';

import { Trade } from '../models/trade.model';
import { Setup } from '../models/setup.model';
import { TradeGroup } from '../models/trade-group.model';
import { LexiconItem } from '../models/lexicon.model';
import { WatchlistItem } from '../models/watchlist.model';
import { Dividend } from '../models/dividend.model';
import { PairNote } from '../models/pair-analysis.model';
import { isPlatformBrowser } from '@angular/common';
import { Setting } from '../models/setting.model';

@Injectable({
  providedIn: 'root'
})
export class AppDatabase extends Dexie {
  private platformId = inject(PLATFORM_ID);
  trades!: Table<Trade, string>;
  setups!: Table<Setup, string>;
  tradeGroups!: Table<TradeGroup, string>;
  lexicon!: Table<LexiconItem, string>;
  watchlist!: Table<WatchlistItem, string>;
  dividends!: Table<Dividend, string>;
  pairNotes!: Table<PairNote, string>;
  settings!: Table<Setting, string>;

  constructor() {
    super('PaperTradingDB');

    // Configure the database only if we are in the browser to avoid SSR errors
    if (isPlatformBrowser(this.platformId)) {
      // Schema and indexing definition (++id = auto-increment primary key)
      this.version(5).stores({
        trades: 'id, pair, date, entryPrice, exitPrice, mode, setupId, groupId, isBacktest',
        setups: 'id, name',
        tradeGroups: 'id, name',
        lexicon: 'id, category, title, content, images, updatedAt',
        watchlist: 'id, pair, status',
        dividends: 'id, asset, paymentDate',
        pairNotes: 'id, pair, date',
        settings: 'key'
      });
    }
  }

  /**
   * Fetch all trades from the database.
   * @returns A promise that resolves to an array of Trade objects.
   */
  async getTrades(): Promise<Trade[]> {
    if (!isPlatformBrowser(this.platformId)) {
      return []; // Retourne un tableau vide côté serveur
    }
    return await this.trades.toArray();
  }

  /**
   * Fetch all setups from the database.
   * @returns A promise that resolves to an array of Setup objects. 
  */
  public async exportDatabaseBlob(): Promise<Blob | null> {
    if (!isPlatformBrowser(this.platformId)) return null;
    const { exportDB } = await import('dexie-export-import');
    return await exportDB(this);
  }

  /**
   * Import a database blob into the current database.
   * @param file The file to import.
   * @returns A promise that resolves when the import is complete.
   */
  public async importDatabaseBlob(file: File): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    const { importInto } = await import('dexie-export-import');
    await importInto(this, file, { clearTablesBeforeImport: true });
  }
  
  /**
   * Update the available cash in the database.
   * @returns A promise that resolves when the update is complete.
   */
  public async updateAvailableCash(amount: number): Promise<void> {
    await this.settings.put({ key: 'availableCash', value: amount });
  }

  /**
   * Fetch the available cash from the database.
   * @returns A promise that resolves to the available cash amount.
   */
  public async getAvailableCash(): Promise<number> {
    if (!isPlatformBrowser(this.platformId) || !this.settings) {
      return 0;
    }
    const record = await this.settings.get('availableCash');
    return record ? record.value : 0;
  }

  /**
   * Fetch all CELI settings from the database.
   * @returns A promise that resolves to an array of CELI settings.
   */
  public async getCeliSettings(): Promise<{ key: string; year: number; amount: number }[]> {
    if (!isPlatformBrowser(this.platformId) || !this.settings) {
      return [];
    }
    const settings = await this.settings.filter(s => s.key.startsWith('CELI_')).toArray() ?? [];
    return settings.map(s => ({
      key: s.key,
      year: parseInt(s.key.split('_')[1], 10),
      amount: s.value
    }));
  }

  /**
   * Update a CELI setting in the database.
   * @param year The year of the setting to update.
   * @param amount The new amount for the setting.
   * @returns A promise that resolves when the update is complete.
   */
  public async updateCeliSetting(year: number, amount: number): Promise<void> {
    const key = `CELI_${year}`;
    await this.settings.put({ key, value: amount });
  }
}