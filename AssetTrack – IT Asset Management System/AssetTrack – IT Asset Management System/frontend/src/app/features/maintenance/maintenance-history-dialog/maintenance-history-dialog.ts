import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { Subscription } from 'rxjs';

import { AssetMaintenance, MaintenanceStatus } from '../../../models/maintenance.model';
import { MaintenanceService } from '../../../services/maintenance.service';

@Component({
  selector: 'app-maintenance-history-dialog',
  standalone: true,
  imports: [ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule, TableModule],
  templateUrl: './maintenance-history-dialog.html',
  styleUrl: './maintenance-history-dialog.scss'
})
export class MaintenanceHistoryDialog implements OnChanges, OnDestroy {
  @Input() visible = false;
  @Input() record: AssetMaintenance | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();

  readonly history = signal<AssetMaintenance[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  private historyRequest?: Subscription;

  constructor(private maintenanceService: MaintenanceService) {}

  ngOnChanges(changes: SimpleChanges): void {
    const opened = changes['visible']?.currentValue === true;
    const recordChanged = !!changes['record'] && this.visible;
    if (this.visible && (opened || recordChanged)) this.loadHistory();
  }

  ngOnDestroy(): void {
    this.historyRequest?.unsubscribe();
  }

  loadHistory(): void {
    const assetId = this.record?.asset;
    if (assetId == null || !Number.isInteger(assetId) || assetId <= 0) {
      this.history.set([]);
      this.loadError.set('Maintenance history could not be loaded because the asset ID is invalid.');
      this.loading.set(false);
      return;
    }

    this.historyRequest?.unsubscribe();
    this.loading.set(true);
    this.loadError.set('');
    this.history.set([]);
    this.historyRequest = this.maintenanceService.getMaintenance('', '', assetId).subscribe({
      next: (records) => {
        this.history.set([...records].sort((left, right) =>
          right.reported_date.localeCompare(left.reported_date) || right.id - left.id
        ));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading maintenance history:', error);
        this.loading.set(false);
        this.loadError.set('Maintenance history could not be loaded. Please try again.');
      }
    });
  }

  statusLabel(status: MaintenanceStatus): string {
    return status === 'in_progress' ? 'In Progress' : status === 'open' ? 'Open' : 'Completed';
  }

  formatCost(cost: AssetMaintenance['cost']): string {
    if (cost == null || cost === '') return '\u2014';
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(Number(cost));
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }
}
