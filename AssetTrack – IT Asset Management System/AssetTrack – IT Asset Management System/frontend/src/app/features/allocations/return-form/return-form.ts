import { HttpErrorResponse } from '@angular/common/http';
import {
  Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TextareaModule } from 'primeng/textarea';

import { AssetAllocation } from '../../../models/asset-allocation.model';
import { AssetAllocationService } from '../../../services/asset-allocation.service';

@Component({
  selector: 'app-return-form',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, ProgressSpinnerModule, TextareaModule],
  templateUrl: './return-form.html',
  styleUrl: './return-form.scss'
})
export class ReturnForm implements OnChanges {
  @Input() visible = false;
  @Input() allocationId: number | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() saved = new EventEmitter<void>();
  @Output() requestFailed = new EventEmitter<string>();

  readonly allocation = signal<AssetAllocation | null>(null);
  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly loadFailed = signal(false);
  returnedDate = this.today();
  returnNotes = '';
  returnedDateError = '';
  statusError = '';

  constructor(private allocationService: AssetAllocationService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (this.visible && (changes['visible']?.currentValue === true || changes['allocationId'])) {
      this.returnedDate = this.today();
      this.returnNotes = '';
      this.returnedDateError = '';
      this.statusError = '';
      this.loadAllocation();
    }
  }

  loadAllocation(): void {
    if (this.allocationId == null || !Number.isInteger(this.allocationId) || this.allocationId <= 0) {
      this.loading.set(false);
      this.loadFailed.set(true);
      this.requestFailed.emit('The allocation ID is invalid.');
      return;
    }
    this.loading.set(true);
    this.loadFailed.set(false);
    this.allocationService.getAllocation(this.allocationId).subscribe({
      next: (allocation) => {
        this.allocation.set(allocation);
        this.loading.set(false);
        if (allocation.status !== 'allocated') {
          this.statusError = 'This allocation has already been returned.';
        }
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading allocation for return:', error);
        this.loading.set(false);
        this.loadFailed.set(true);
        this.requestFailed.emit(this.errorDetail(error, 'Allocation details could not be loaded.'));
      }
    });
  }

  clearReturnDateError(): void {
    this.returnedDateError = '';
  }

  saveReturn(): void {
    const allocation = this.allocation();
    if (!allocation || allocation.status !== 'allocated') {
      this.statusError = 'This allocation has already been returned.';
      return;
    }
    this.returnedDateError = this.returnedDate ? '' : 'Returned date is required.';
    this.statusError = '';
    if (this.returnedDate && this.returnedDate < allocation.assigned_date) {
      this.returnedDateError = 'Returned date cannot be earlier than assigned date.';
    }
    if (this.returnedDateError) return;

    const payload = {
      returned_date: this.returnedDate,
      ...(this.returnNotes.trim() ? { notes: this.returnNotes.trim() } : {})
    };
    this.submitting.set(true);
    this.allocationService.returnAllocation(allocation.id, payload).subscribe({
      next: () => {
        this.submitting.set(false);
        this.visibleChange.emit(false);
        this.saved.emit();
      },
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        const response = error.error as Record<string, unknown> | null;
        this.returnedDateError = this.fieldError(response?.['returned_date']);
        this.statusError = this.fieldError(response?.['status']);
        if (this.statusError) {
          this.allocation.update((current) => current ? { ...current, status: 'returned' } : current);
        }
        this.requestFailed.emit(this.errorDetail(error, 'The asset could not be returned.'));
      }
    });
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  private fieldError(value: unknown): string {
    if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string').join(' ');
    return typeof value === 'string' ? value : '';
  }

  private errorDetail(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    return typeof detail === 'string' ? detail : fallback;
  }

  private today(): string {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  }
}
