import { ChangeDetectorRef, Component, inject, signal, OnInit, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppDatabase } from '../../services/app-database.service';

export interface CeliYearItem {
  key: string;    // ex: 'CELI_2026'
  year: number;   // ex: 2026
  amount: number; // ex: 7000
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.html'
})
export class SettingsComponent {
  private readonly db = inject(AppDatabase);
  private readonly cdr = inject(ChangeDetectorRef);

  /** Signals */
  public availableCash = signal<number>(0);
  public isModalOpen = signal<boolean>(false);
  public tempCashValue = signal<number>(0);
  public readonly isExporting = signal<boolean>(false);
  public readonly isImporting = signal<boolean>(false);
  public readonly statusMessage = signal<{ text: string; isError: boolean } | null>(null);

  // --- CELI ---
  public readonly celiItems = signal<CeliYearItem[]>([]);
  public readonly isCeliModalOpen = signal<boolean>(false);
  public readonly tempCeliYear = signal<number>(new Date().getFullYear());
  public readonly tempCeliAmount = signal<number>(7000);

  /** Computed dynamic values */
  // --- CELI ---
  public readonly totalCeliAmount = computed<number>(() =>
    this.celiItems().reduce((sum, item) => sum + item.amount, 0)
  );

  /**
   * Lifecycle hook called when the component is initialized.
   * Loads the available cash and CELI settings from the database.
   * @returns Promise<void>
   */
  public async ngOnInit(): Promise<void> {
    await this.loadAvailableCash();
    await this.loadCeliSettings();
  }

  /**
   * Loads the available cash from the database and updates the signal.
   * @returns Promise<void> 
   */
  public async loadAvailableCash(): Promise<void> {
    try {
      const cash = await this.db.getAvailableCash();
      this.availableCash.set(cash);
    } catch (error) {
      console.error('Erreur lors du chargement du cashflow :', error);
    } finally {
      this.cdr.markForCheck();
    }
  }

  /**
   * Opens the modal for editing the available cash value.
   * @returns void
   */
  public openCashModal(): void {
    this.tempCashValue.set(this.availableCash());
    this.isModalOpen.set(true);
    this.cdr.markForCheck();
  }

  /**
   * Closes the modal for editing the available cash value.
   * @returns void
   */
  public closeCashModal(): void {
    this.isModalOpen.set(false);
    this.cdr.markForCheck();
  }

  /**
   * Saves the available cash value to the database and updates the signal.
   * @returns Promise<void>
   */
  public async saveCashflow(): Promise<void> {
    try {
      const newAmount = Number(this.tempCashValue()) || 0;
      await this.db.updateAvailableCash(newAmount);
      this.availableCash.set(newAmount);
      this.closeCashModal();
    } catch (error) {
      console.error('Erreur lors de la mise à jour du cashflow :', error);
    }
  }

  /**
   * Loads the CELI settings from the database and updates the signal.
   * @returns Promise<void>
   */
  public async loadCeliSettings(): Promise<void> {
    try {
      const rows = await this.db
        .getCeliSettings();
      this.celiItems.set(rows);
    } catch (error) {
      console.error('Erreur lors du chargement des paramètres CELI :', error);
    } finally {
      this.cdr.markForCheck();
    }
  }

  /**
   * Opens the modal for adding or editing a CELI year item.
   * If an existing item is provided, it pre-fills the modal with its values.
   * @param existing Optional existing CeliYearItem to edit.
   * @returns void
   */
  public openCeliModal(existing?: CeliYearItem): void {
    if (existing) {
      this.tempCeliYear.set(existing.year);
      this.tempCeliAmount.set(existing.amount);
    } else {
      const usedYears = new Set(this.celiItems().map(i => i.year));
      let candidateYear = new Date().getFullYear();
      while (usedYears.has(candidateYear)) {
        candidateYear += 1;
      }
      this.tempCeliYear.set(candidateYear);
      this.tempCeliAmount.set(7000);
    }
    this.isCeliModalOpen.set(true);
    this.cdr.markForCheck();
  }

  /**
   * Closes the modal for adding or editing a CELI year item.
   * @returns void
   */
  public closeCeliModal(): void {
    this.isCeliModalOpen.set(false);
    this.cdr.markForCheck();
  }

  /**
   * Saves the CELI setting to the database and updates the signal.
   * @returns Promise<void>
   */
  public async saveCeliSetting(): Promise<void> {
    const year = Number(this.tempCeliYear());
    const amount = Number(this.tempCeliAmount());

    try {
      await this.db.updateCeliSetting(year, amount);
      await this.loadCeliSettings();
      this.closeCeliModal();
    } catch (error) {
      console.error('Erreur lors de l\'enregistrement du plafond CELI :', error);
      this.cdr.markForCheck();
    }
  }

  /**
   * Deletes a CELI setting from the database and updates the signal.
   * @param item The CeliYearItem to delete.
   * @returns Promise<void>
   */
  public async deleteCeliSetting(item: CeliYearItem): Promise<void> {
    if (!confirm(`Supprimer le plafond ${item.key} (${item.year}) ?`)) return;

    try {
      await this.db.table('setting').delete(item.key);
      await this.loadCeliSettings();
    } catch (error) {
      console.error('Erreur lors de la suppression du plafond CELI :', error);
    }
  }

  /**
   * Exports the entire database as a JSON blob and triggers a download.
   * @returns Promise<void>
   */
  public async exportData(): Promise<void> {
    this.isExporting.set(true);
    this.statusMessage.set(null);

    try {
      const blob: Blob | null = await this.db.exportDatabaseBlob();
      if (!blob) throw new Error('Export indisponible côté serveur.');

      const url: string = URL.createObjectURL(blob);
      const anchor: HTMLAnchorElement = document.createElement('a');
      const dateStr: string = new Date().toISOString().slice(0, 10);
      
      anchor.href = url;
      anchor.download = `trading-log-backup-${dateStr}.json`;
      anchor.click();
      URL.revokeObjectURL(url);

      this.statusMessage.set({ text: 'Sauvegarde exportée avec succès !', isError: false });
    } catch (error: unknown) {
      console.error('Erreur lors de l\'export :', error);
      this.statusMessage.set({ text: 'Échec de l\'exportation de la base.', isError: true });
    } finally {
      this.isExporting.set(false);
      this.cdr.markForCheck();
    }
  }

  /**
   * Handles the selection of a JSON file for importing the database.
   * Validates the file type and prompts the user for confirmation before proceeding.
   * @param event The file input change event.
   * @returns Promise<void>
   * */
  public async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file: File = input.files[0];
    if (!file.name.endsWith('.json')) {
      this.statusMessage.set({ text: 'Veuillez sélectionner un fichier JSON valide.', isError: true });
      return;
    }

    if (!confirm('Attention : l\'importation remplacera toutes les données actuelles. Continuer ?')) {
      input.value = ''; // Reset input
      return;
    }

    this.isImporting.set(true);
    this.statusMessage.set(null);

    try {
      await this.db.importDatabaseBlob(file);
      this.statusMessage.set({ text: 'Données importées avec succès !', isError: false });
    } catch (error: unknown) {
      console.error('Erreur lors de l\'import :', error);
      this.statusMessage.set({ text: 'Échec de l\'importation du fichier JSON.', isError: true });
    } finally {
      this.isImporting.set(false);
      input.value = ''; // Reset input
      this.cdr.markForCheck();
    }
  }
}