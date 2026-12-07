import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { Subscription } from 'rxjs';

import { AssetAllocation } from '../../../models/asset-allocation.model';
import { AssetAllocationService } from '../../../services/asset-allocation.service';

@Component({
  selector: 'app-allocation-history-dialog',
  standalone: true,
  imports: [ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule, TableModule],
  templateUrl: './allocation-history-dialog.html',
  styleUrl: './allocation-history-dialog.scss'
})
export class AllocationHistoryDialog implements OnChanges, OnDestroy {
  @Input() visible = false;
  @Input() assetId: number | null = null;
  @Input() assetTag = '';
  @Input() assetName = '';
  @Output() visibleChange = new EventEmitter<boolean>();

  readonly history = signal<AssetAllocation[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  private historyRequest?: Subscription;

  constructor(private allocationService: AssetAllocationService) {}

  ngOnChanges(changes: SimpleChanges): void {
    const opened = changes['visible']?.currentValue === true;
    const selectedAssetChanged = !!changes['assetId'] && this.visible;
    if (this.visible && (opened || selectedAssetChanged)) {
      this.loadHistory();
    }
  }

  ngOnDestroy(): void {
    this.historyRequest?.unsubscribe();
  }

  loadHistory(): void {
    if (this.assetId == null || !Number.isInteger(this.assetId) || this.assetId <= 0) {
      this.history.set([]);
      this.loadError.set('Asset history could not be loaded because the asset ID is invalid.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.loadError.set('');
    this.history.set([]);
    this.historyRequest?.unsubscribe();
    this.historyRequest = this.allocationService.getAssetHistory(this.assetId).subscribe({
      next: (records) => {
        this.history.set([...records].sort((left, right) =>
          right.assigned_date.localeCompare(left.assigned_date) || right.id - left.id
        ));
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading asset allocation history:', error);
        this.loading.set(false);
        this.loadError.set('Asset allocation history could not be loaded. Please try again.');
      }
    });
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }
}
