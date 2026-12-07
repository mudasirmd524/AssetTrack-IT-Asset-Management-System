import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import {
  Observable,
  Subject,
  Subscription,
  debounceTime,
  distinctUntilChanged
} from 'rxjs';

import { Department } from '../../../models/department.model';
import { Designation } from '../../../models/designation.model';
import { DepartmentService } from '../../../services/department.service';
import { DesignationService } from '../../../services/designation.service';
import { DesignationForm } from '../designation-form/designation-form';

@Component({
  selector: 'app-designation-list',
  standalone: true,
  imports: [TableModule, ToastModule, ConfirmDialogModule, DesignationForm],
  providers: [MessageService, ConfirmationService],
  templateUrl: './designation-list.html',
  styleUrl: './designation-list.scss'
})
export class DesignationList implements OnInit, OnDestroy {
  readonly designations = signal<Designation[]>([]);
  readonly departments = signal<Department[]>([]);
  readonly formErrors = signal({ name: '', code: '', department: '', is_active: '' });

  readonly showDialog = signal(false);
  readonly selectedDesignation = signal<Designation | null>(null);
  statusFilter = 'active';
  searchTerm = '';

  private readonly searchChanges = new Subject<string>();
  private searchSubscription?: Subscription;
  private designationRequest?: Subscription;

  constructor(
    private designationService: DesignationService,
    private departmentService: DepartmentService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.searchSubscription = this.searchChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => this.loadDesignations());

    this.loadDepartments();
    this.loadDesignations();
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.designationRequest?.unsubscribe();
  }

  loadDepartments(): void {
    this.departmentService.getDepartments('active').subscribe({
      next: (departments) => this.departments.set(departments),
      error: (error) => {
        console.error('Error fetching departments:', error);
        this.showError('Departments could not be loaded.');
      }
    });
  }

  loadDesignations(): void {
    this.designationRequest?.unsubscribe();
    this.designationRequest = this.designationService
      .getDesignations(this.statusFilter, this.searchTerm)
      .subscribe({
        next: (designations) => this.designations.set(designations),
        error: (error) => {
          console.error('Error fetching designations:', error);
          this.showError('Designations could not be loaded.');
        }
      });
  }

  onSearchChange(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.searchChanges.next(this.searchTerm);
  }

  onStatusChange(event: Event): void {
    this.statusFilter = (event.target as HTMLSelectElement).value;
    this.loadDesignations();
  }

  openAddDialog(): void {
    this.selectedDesignation.set(null);
    this.clearFormErrors();
    this.showDialog.set(true);
  }

  openEditDialog(designation: Designation): void {
    this.selectedDesignation.set(designation);
    this.clearFormErrors();
    this.showDialog.set(true);
  }

  saveDesignation(designation: Designation): void {
    this.clearFormErrors();

    const selectedDesignation = this.selectedDesignation();
    const request = selectedDesignation
      ? this.designationService.updateDesignation(selectedDesignation.id, designation)
      : this.designationService.createDesignation(designation);
    const successSummary = selectedDesignation
      ? 'Designation updated'
      : 'Designation created';

    request.subscribe({
      next: () => {
        this.showDialog.set(false);
        this.selectedDesignation.set(null);
        this.loadDesignations();
        this.messageService.add({
          severity: 'success',
          summary: successSummary,
          detail: 'Designation was saved successfully.'
        });
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error saving designation:', error);
        this.setFormErrors(error);
        this.messageService.add({
          severity: 'error',
          summary: 'Could not save designation',
          detail: this.errorDetail(error, 'Correct the highlighted fields and try again.')
        });
      }
    });
  }

  deactivateDesignation(designation: Designation): void {
    this.confirmationService.confirm({
      header: 'Deactivate Designation',
      message: 'Are you sure you want to deactivate this designation?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Deactivate',
      rejectLabel: 'Cancel',
      accept: () => this.setDesignationActive(designation, false)
    });
  }

  restoreDesignation(designation: Designation): void {
    this.confirmationService.confirm({
      header: 'Restore Designation',
      message: 'Are you sure you want to restore this designation?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Restore',
      rejectLabel: 'Cancel',
      accept: () => this.setDesignationActive(designation, true)
    });
  }

  clearFieldError(field: 'name' | 'code' | 'department' | 'is_active'): void {
    this.formErrors.update((errors) => ({ ...errors, [field]: '' }));
  }

  private setDesignationActive(designation: Designation, isActive: boolean): void {
    const request: Observable<unknown> = isActive
      ? this.designationService.restoreDesignation(designation.id)
      : this.designationService.deactivateDesignation(designation.id);

    request.subscribe({
      next: () => {
        this.loadDesignations();
        this.messageService.add({
          severity: 'success',
          summary: isActive ? 'Designation restored' : 'Designation deactivated',
          detail: `${designation.name} was ${isActive ? 'restored' : 'deactivated'} successfully.`
        });
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error changing designation status:', error);
        this.showError(this.errorDetail(error, 'Unable to update designation status.'));
      }
    });
  }

  private clearFormErrors(): void {
    this.formErrors.set({ name: '', code: '', department: '', is_active: '' });
  }

  private setFormErrors(error: HttpErrorResponse): void {
    const response = error.error as Record<string, unknown> | null;
    this.formErrors.set({
      name: this.fieldError(response?.['name']),
      code: this.fieldError(response?.['code']),
      department: this.fieldError(response?.['department']),
      is_active: this.fieldError(response?.['is_active'])
    });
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

  private showError(detail: string): void {
    this.messageService.add({
      severity: 'error',
      summary: 'Request failed',
      detail
    });
  }
}
