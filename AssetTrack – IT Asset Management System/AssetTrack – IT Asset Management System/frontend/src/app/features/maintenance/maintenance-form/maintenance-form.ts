import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';

import { Asset } from '../../../models/asset.model';
import { AssetMaintenance, CreateAssetMaintenance, MaintenanceStatus } from '../../../models/maintenance.model';
import { AssetService } from '../../../services/asset.service';
import { MaintenanceService } from '../../../services/maintenance.service';

type MaintenanceField =
  | 'asset' | 'issue_title' | 'reported_date' | 'description' | 'vendor' | 'cost' | 'notes'
  | 'status' | 'completed_date';
type MaintenanceErrors = Record<MaintenanceField, string>;
type AssetOption = Asset & { display_label: string };

@Component({
  selector: 'app-maintenance-form',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule, TextareaModule],
  templateUrl: './maintenance-form.html',
  styleUrl: './maintenance-form.scss'
})
export class MaintenanceForm implements OnChanges, OnDestroy {
  @Input() visible = false;
  @Input() record: AssetMaintenance | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() saved = new EventEmitter<'created' | 'updated'>();
  @Output() requestFailed = new EventEmitter<string>();

  readonly assets = signal<AssetOption[]>([]);
  readonly assetsLoading = signal(false);
  readonly submitting = signal(false);
  readonly formErrors = signal<MaintenanceErrors>(this.emptyErrors());

  assetId: number | null = null;
  issueTitle = '';
  reportedDate = this.today();
  description = '';
  vendor = '';
  cost: string | number | null = '';
  notes = '';
  maintenanceStatus: MaintenanceStatus = 'open';
  completedDate = '';
  readonly statusOptions = signal<Array<{ label: string; value: MaintenanceStatus }>>([]);
  assetsError = '';

  private requiredErrors: MaintenanceErrors = this.emptyErrors();
  private assetsRequest?: Subscription;

  constructor(
    private assetService: AssetService,
    private maintenanceService: MaintenanceService,
    private confirmationService: ConfirmationService
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']?.currentValue === true) {
      this.resetForm();
      if (this.record) {
        this.assetsRequest?.unsubscribe();
        this.assetsLoading.set(false);
        this.populateRecord(this.record);
      }
      else this.loadAssets();
    }
  }

  ngOnDestroy(): void {
    this.assetsRequest?.unsubscribe();
  }

  loadAssets(): void {
    this.assetsRequest?.unsubscribe();
    this.assetsLoading.set(true);
    this.assetsError = '';
    this.assetsRequest = this.assetService.getAssets('active').subscribe({
      next: (assets) => {
        this.assets.set(assets
          .filter((asset) => asset.is_active && asset.status === 'available')
          .map((asset) => ({
            ...asset,
            display_label: `${asset.asset_tag} — ${asset.name}`
          })));
        this.assetsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading assets for maintenance:', error);
        this.assetsLoading.set(false);
        this.assetsError = 'Available assets could not be loaded.';
        this.requestFailed.emit(this.errorDetail(error, this.assetsError));
      }
    });
  }

  clearFieldError(field: MaintenanceField): void {
    this.formErrors.update((errors) => ({ ...errors, [field]: '' }));
    this.requiredErrors[field] = '';
  }

  saveMaintenance(): void {
    if (this.submitting()) return;
    if (this.record?.status === 'completed') return;
    if (this.record && !this.isAllowedTransition(this.record.status, this.maintenanceStatus)) {
      this.requiredErrors = { ...this.emptyErrors(), status: 'Choose the next allowed maintenance status.' };
      return;
    }

    this.requiredErrors = {
      ...this.emptyErrors(),
      asset: !this.record && this.assetId == null ? 'Asset is required.' : '',
      issue_title: this.issueTitle.trim() ? '' : 'Issue title is required.',
      reported_date: this.reportedDate ? '' : 'Reported date is required.',
      cost: String(this.cost ?? '').trim() && (!Number.isFinite(Number(this.cost)) || Number(this.cost) < 0)
        ? 'Cost must be a valid non-negative amount.'
        : '',
      completed_date: this.record && this.maintenanceStatus === 'completed'
        ? !this.completedDate
          ? 'A completed date is required.'
          : this.completedDate < this.reportedDate
            ? 'Completed date cannot be before the reported date.'
            : ''
        : ''
    };
    if (Object.values(this.requiredErrors).some(Boolean)) return;

    this.formErrors.set(this.emptyErrors());
    if (this.record) {
      if (this.maintenanceStatus === 'completed') {
        this.confirmationService.confirm({
          header: 'Complete Maintenance',
          message: 'Are you sure you want to mark this maintenance record as completed?',
          icon: 'pi pi-exclamation-triangle',
          acceptLabel: 'Complete',
          rejectLabel: 'Cancel',
          accept: () => this.submitUpdate()
        });
        return;
      }
      this.submitUpdate();
      return;
    }

    const payload: CreateAssetMaintenance = {
      asset: this.assetId as number,
      issue_title: this.issueTitle.trim(),
      reported_date: this.reportedDate,
      ...(this.description.trim() ? { description: this.description.trim() } : {}),
      ...(this.vendor.trim() ? { vendor: this.vendor.trim() } : {}),
      ...(String(this.cost ?? '').trim() ? { cost: String(this.cost).trim() } : {}),
      ...(this.notes.trim() ? { notes: this.notes.trim() } : {})
    };
    this.submitting.set(true);
    this.maintenanceService.createMaintenance(payload).subscribe({
      next: () => {
        this.submitting.set(false);
        this.resetForm();
        this.visibleChange.emit(false);
        this.saved.emit('created');
      },
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.setFormErrors(error);
        this.requestFailed.emit(this.errorDetail(error, 'Maintenance could not be created.'));
      }
    });
  }

  onReportedDateChange(): void {
    this.clearFieldError('reported_date');
    this.clearFieldError('completed_date');
  }

  onStatusChange(status: MaintenanceStatus): void {
    if (this.record && !this.isAllowedTransition(this.record.status, status)) {
      this.maintenanceStatus = this.record.status;
      return;
    }
    this.maintenanceStatus = status;
    this.clearFieldError('status');
    if (status === 'completed' && !this.completedDate) this.completedDate = this.today();
    if (status !== 'completed') {
      this.completedDate = '';
      this.clearFieldError('completed_date');
    }
  }

  private isAllowedTransition(current: MaintenanceStatus, next: MaintenanceStatus): boolean {
    if (current === 'open') return next === 'open' || next === 'in_progress';
    if (current === 'in_progress') return next === 'in_progress' || next === 'completed';
    return false;
  }

  closeDialog(): void {
    if (this.submitting()) return;
    this.resetForm();
    this.visibleChange.emit(false);
  }

  validationError(field: MaintenanceField): string {
    return this.formErrors()[field] || this.requiredErrors[field];
  }

  private resetForm(): void {
    this.assetId = null;
    this.issueTitle = '';
    this.reportedDate = this.today();
    this.description = '';
    this.vendor = '';
    this.cost = '';
    this.notes = '';
    this.maintenanceStatus = 'open';
    this.completedDate = '';
    this.statusOptions.set([]);
    this.assetsError = '';
    this.formErrors.set(this.emptyErrors());
    this.requiredErrors = this.emptyErrors();
  }

  private populateRecord(record: AssetMaintenance): void {
    this.issueTitle = record.issue_title;
    this.reportedDate = record.reported_date;
    this.description = record.description ?? '';
    this.vendor = record.vendor ?? '';
    this.cost = record.cost ?? '';
    this.notes = record.notes ?? '';
    this.maintenanceStatus = record.status;
    this.completedDate = record.completed_date ?? '';
    this.statusOptions.set(record.status === 'open'
      ? [
          { label: 'Open', value: 'open' },
          { label: 'In Progress', value: 'in_progress' }
        ]
      : record.status === 'in_progress'
        ? [
            { label: 'In Progress', value: 'in_progress' },
            { label: 'Completed', value: 'completed' }
          ]
        : [{ label: 'Completed', value: 'completed' }]);
  }

  private submitUpdate(): void {
    if (!this.record || this.submitting()) return;
    this.submitting.set(true);
    this.maintenanceService.updateMaintenance(this.record.id, {
      issue_title: this.issueTitle.trim(),
      reported_date: this.reportedDate,
      description: this.description.trim(),
      vendor: this.vendor.trim(),
      cost: String(this.cost ?? '').trim() ? String(this.cost).trim() : null,
      notes: this.notes.trim(),
      status: this.maintenanceStatus,
      ...(this.maintenanceStatus === 'completed' ? { completed_date: this.completedDate } : {})
    }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.resetForm();
        this.visibleChange.emit(false);
        this.saved.emit('updated');
      },
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.setFormErrors(error);
        this.requestFailed.emit(this.errorDetail(error, 'Maintenance could not be updated.'));
      }
    });
  }

  private setFormErrors(error: HttpErrorResponse): void {
    const response = error.error as Record<string, unknown> | null;
    const errors = this.emptyErrors();
    for (const field of Object.keys(errors) as MaintenanceField[]) {
      errors[field] = this.fieldError(response?.[field]);
    }
    this.formErrors.set(errors);
  }

  private fieldError(value: unknown): string {
    if (Array.isArray(value)) {
      return value.filter((message): message is string => typeof message === 'string').join(' ');
    }
    return typeof value === 'string' ? value : '';
  }

  private errorDetail(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    return typeof detail === 'string' ? detail : fallback;
  }

  private today(): string {
    const date = new Date();
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 10);
  }

  private emptyErrors(): MaintenanceErrors {
    return {
      asset: '', issue_title: '', reported_date: '', description: '',
      vendor: '', cost: '', notes: '', status: '', completed_date: ''
    };
  }
}
