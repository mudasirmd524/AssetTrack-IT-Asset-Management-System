import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { forkJoin } from 'rxjs';

import { Asset } from '../../../models/asset.model';
import { CreateAssetAllocation } from '../../../models/asset-allocation.model';
import { Employee } from '../../../models/employee.model';
import { AssetService } from '../../../services/asset.service';
import { AssetAllocationService } from '../../../services/asset-allocation.service';
import { EmployeeService } from '../../../services/employee.service';

type AllocationField = 'asset' | 'employee' | 'assigned_date' | 'expected_return_date' | 'notes';
type AllocationErrors = Record<AllocationField, string>;
type AssetOption = Asset & { display_label: string };
type EmployeeOption = Employee & { display_label: string };

@Component({
  selector: 'app-assignment-form',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule, TextareaModule],
  templateUrl: './assignment-form.html',
  styleUrl: './assignment-form.scss'
})
export class AssignmentForm implements OnChanges {
  @Input() visible = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() saved = new EventEmitter<void>();
  @Output() requestFailed = new EventEmitter<string>();

  readonly assets = signal<AssetOption[]>([]);
  readonly employees = signal<EmployeeOption[]>([]);
  readonly lookupsLoading = signal(true);
  readonly submitting = signal(false);
  readonly formErrors = signal<AllocationErrors>(this.emptyErrors());

  assetId: number | null = null;
  employeeId: number | null = null;
  assignedDate = this.today();
  expectedReturnDate = '';
  notes = '';
  private requiredErrors: AllocationErrors = this.emptyErrors();

  constructor(
    private assetService: AssetService,
    private employeeService: EmployeeService,
    private allocationService: AssetAllocationService
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible']?.currentValue === true) {
      this.assetId = null;
      this.employeeId = null;
      this.assignedDate = this.today();
      this.expectedReturnDate = '';
      this.notes = '';
      this.formErrors.set(this.emptyErrors());
      this.requiredErrors = this.emptyErrors();
      this.loadChoices();
    }
  }

  loadChoices(): void {
    this.lookupsLoading.set(true);
    forkJoin({
      assets: this.assetService.getAssets('active'),
      employees: this.employeeService.getEmployees('active')
    }).subscribe({
      next: ({ assets, employees }) => {
        this.assets.set(assets
          .filter((asset) => asset.is_active && asset.status === 'available')
          .map((asset) => ({ ...asset, display_label: `${asset.asset_tag} — ${asset.name}` })));
        this.employees.set(employees
          .filter((employee) => employee.is_active)
          .map((employee) => ({
            ...employee,
            display_label: `${employee.employee_id} — ${employee.first_name} ${employee.last_name}`
          })));
        this.lookupsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading assignment choices:', error);
        this.lookupsLoading.set(false);
        this.requestFailed.emit('Available assets and employees could not be loaded.');
      }
    });
  }

  clearFieldError(field: AllocationField): void {
    this.formErrors.update((errors) => ({ ...errors, [field]: '' }));
    this.requiredErrors[field] = '';
  }

  saveAllocation(): void {
    this.requiredErrors = {
      ...this.emptyErrors(),
      asset: this.assetId == null ? 'Asset is required.' : '',
      employee: this.employeeId == null ? 'Employee is required.' : '',
      assigned_date: this.assignedDate ? '' : 'Assigned date is required.'
    };
    if (this.expectedReturnDate && this.assignedDate && this.expectedReturnDate < this.assignedDate) {
      this.requiredErrors.expected_return_date = 'Expected return date cannot be earlier than assigned date.';
    }
    if (Object.values(this.requiredErrors).some(Boolean)) return;

    const payload: CreateAssetAllocation = {
      asset: this.assetId as number,
      employee: this.employeeId as number,
      assigned_date: this.assignedDate,
      expected_return_date: this.expectedReturnDate || null,
      notes: this.notes.trim()
    };
    this.formErrors.set(this.emptyErrors());
    this.submitting.set(true);
    this.allocationService.createAllocation(payload).subscribe({
      next: () => {
        this.submitting.set(false);
        this.visibleChange.emit(false);
        this.saved.emit();
      },
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.setFormErrors(error);
        this.requestFailed.emit(this.errorDetail(error, 'The allocation could not be created.'));
      }
    });
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  validationError(field: AllocationField): string {
    return this.formErrors()[field] || this.requiredErrors[field];
  }

  private setFormErrors(error: HttpErrorResponse): void {
    const response = error.error as Record<string, unknown> | null;
    const errors = this.emptyErrors();
    for (const field of Object.keys(errors) as AllocationField[]) {
      const value = response?.[field];
      errors[field] = Array.isArray(value)
        ? value.filter((message): message is string => typeof message === 'string').join(' ')
        : typeof value === 'string' ? value : '';
    }
    this.formErrors.set(errors);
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

  private emptyErrors(): AllocationErrors {
    return { asset: '', employee: '', assigned_date: '', expected_return_date: '', notes: '' };
  }
}
