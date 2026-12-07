import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';

import { AssetMaintenance, MaintenanceStatus } from '../../../models/maintenance.model';
import { MaintenanceService } from '../../../services/maintenance.service';
import { MaintenanceForm } from '../maintenance-form/maintenance-form';
import { MaintenanceHistoryDialog } from '../maintenance-history-dialog/maintenance-history-dialog';

@Component({
  selector: 'app-maintenance-list',
  standalone: true,
  imports: [ConfirmDialogModule, MaintenanceForm, MaintenanceHistoryDialog, MessageModule, TableModule, ToastModule],
  providers: [ConfirmationService, MessageService],
  templateUrl: './maintenance-list.html',
  styleUrl: './maintenance-list.scss'
})
export class MaintenanceList implements OnInit, OnDestroy {
  readonly records = signal<AssetMaintenance[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly createDialogVisible = signal(false);
  readonly selectedRecord = signal<AssetMaintenance | null>(null);
  readonly historyDialogVisible = signal(false);
  readonly historyRecord = signal<AssetMaintenance | null>(null);

  searchTerm = '';
  statusFilter = 'all';

  private readonly searchChanges = new Subject<string>();
  private searchSubscription?: Subscription;
  private maintenanceRequest?: Subscription;

  readonly statusOptions: Array<{ label: string; value: string }> = [
    { label: 'All', value: 'all' },
    { label: 'Open', value: 'open' },
    { label: 'In Progress', value: 'in_progress' },
    { label: 'Completed', value: 'completed' }
  ];

  constructor(
    private maintenanceService: MaintenanceService,
    private messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.searchSubscription = this.searchChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => this.loadMaintenance());
    this.loadMaintenance();
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.maintenanceRequest?.unsubscribe();
  }

  loadMaintenance(): void {
    this.maintenanceRequest?.unsubscribe();
    this.loading.set(true);
    this.loadError.set('');
    this.maintenanceRequest = this.maintenanceService
      .getMaintenance(this.searchTerm, this.statusFilter)
      .subscribe({
        next: (records) => {
          this.records.set(records);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error loading maintenance records:', error);
          const detail = this.errorDetail(error, 'Maintenance records could not be loaded.');
          this.loadError.set(detail);
          this.loading.set(false);
          this.showError(detail);
        }
      });
  }

  onSearchChange(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.searchChanges.next(this.searchTerm);
  }

  onStatusChange(event: Event): void {
    this.statusFilter = (event.target as HTMLSelectElement).value;
    this.loadMaintenance();
  }

  statusLabel(status: MaintenanceStatus): string {
    return this.statusOptions.find((option) => option.value === status)?.label ?? status;
  }

  formatCost(cost: AssetMaintenance['cost']): string {
    if (cost == null || cost === '') return '—';
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(Number(cost));
  }

  createMaintenance(): void {
    this.selectedRecord.set(null);
    this.createDialogVisible.set(true);
  }

  onMaintenanceSaved(mode: 'created' | 'updated'): void {
    const record = this.selectedRecord();
    this.createDialogVisible.set(false);
    this.selectedRecord.set(null);
    this.loadMaintenance();
    this.messageService.add({
      severity: 'success',
      summary: mode === 'created' ? 'Maintenance created' : 'Maintenance updated',
      detail: mode === 'created'
        ? 'The maintenance record was created successfully.'
        : `${record?.asset_tag ?? 'Maintenance'} was updated successfully.`
    });
  }

  onFormRequestFailed(detail: string): void {
    this.showError(detail);
  }

  viewMaintenance(record: AssetMaintenance): void {
    this.historyRecord.set(record);
    this.historyDialogVisible.set(true);
  }

  onHistoryDialogVisibleChange(visible: boolean): void {
    this.historyDialogVisible.set(visible);
    if (!visible) this.historyRecord.set(null);
  }

  editMaintenance(record: AssetMaintenance): void {
    if (record.status === 'completed') return;
    this.selectedRecord.set(record);
    this.createDialogVisible.set(true);
  }

  private errorDetail(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    return typeof detail === 'string' ? detail : fallback;
  }

  private showError(detail: string): void {
    this.messageService.add({ severity: 'error', summary: 'Request failed', detail });
  }
}
