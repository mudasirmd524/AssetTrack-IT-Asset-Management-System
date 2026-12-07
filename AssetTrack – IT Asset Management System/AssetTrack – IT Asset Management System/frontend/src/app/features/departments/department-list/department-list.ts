
import { Component, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';

import { Department } from '../../../models/department.model';
import { DepartmentService } from '../../../services/department.service';
import { DepartmentForm } from '../department-form/department-form';

import { TableModule } from 'primeng/table';

@Component({
  selector: 'app-department-list',
  standalone: true,
  imports: [
    TableModule,
    ToastModule,
    ConfirmDialogModule,
    DepartmentForm
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './department-list.html',
  styleUrl: './department-list.scss'
})
export class DepartmentList implements OnInit {

  readonly departments = signal<Department[]>([]);

  showDialog = false;
  selectedDepartment: Department | null = null;

  statusFilter = 'active';
  searchTerm = '';
  readonly formErrors = signal({ name: '', code: '' });
  private departmentsRequest?: Subscription;

  constructor(
    private departmentService: DepartmentService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.loadDepartments();
  }

  // Load departments
  loadDepartments(): void {
    // Cancel any older list request so a slower response cannot replace the
    // results for the most recently selected status.
    this.departmentsRequest?.unsubscribe();
    this.departmentsRequest = this.departmentService
      .getDepartments(this.statusFilter, this.searchTerm)
      .subscribe({
      next: (data) => {
        this.departments.set(data);
      },
      error: (error) => {
        console.error('Error fetching departments:', error);
      }
    });
  }

  // Search by department name or code
  onSearchChange(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.loadDepartments();
  }

  // Change status filter
  onStatusChange(event: Event): void {
    this.statusFilter = (event.target as HTMLSelectElement).value;
    this.loadDepartments();
  }

  // Open add dialog
  openAddDialog(): void {
    this.selectedDepartment = null;
    this.clearFormErrors();
    this.showDialog = true;
  }

  // Open edit dialog
  openEditDialog(department: Department): void {
    this.selectedDepartment = department;
    this.clearFormErrors();
    this.showDialog = true;
  }

  // Save department
  saveDepartment(department: Department): void {
    this.clearFormErrors();

    if (this.selectedDepartment) {

      this.departmentService
        .updateDepartment(this.selectedDepartment.id, department)
        .subscribe({
          next: () => {
            this.showDialog = false;
            this.loadDepartments();
            this.selectedDepartment = null;
            this.messageService.add({
              severity: 'success',
              summary: 'Department updated',
              detail: 'Department changes were saved.'
            });
          },
          error: (error) => {
            console.error('Error updating department:', error);
            this.setFormErrors(error);
          }
        });

    } else {

      this.departmentService
        .createDepartment(department)
        .subscribe({
          next: () => {
            this.showDialog = false;
            this.loadDepartments();
            this.messageService.add({
              severity: 'success',
              summary: 'Department created',
              detail: 'Department was added successfully.'
            });
          },
          error: (error) => {
            console.error('Error creating department:', error);
            this.setFormErrors(error);
          }
        });

    }
  }

  // Soft delete department
  deleteDepartment(department: Department): void {
    this.confirmationService.confirm({
      header: 'Deactivate Department',
      message: 'Are you sure you want to deactivate this department?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Deactivate',
      rejectLabel: 'Cancel',
      accept: () => this.deactivateDepartment(department)
    });
  }

  // Restore department
  restoreDepartment(department: Department): void {
    this.confirmationService.confirm({
      header: 'Restore Department',
      message: 'Are you sure you want to restore this department?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Restore',
      rejectLabel: 'Cancel',
      accept: () => this.restoreConfirmedDepartment(department)
    });
  }

  private deactivateDepartment(department: Department): void {
    this.departmentService.deleteDepartment(department.id).subscribe({
      next: () => {
        this.loadDepartments();
        this.messageService.add({
          severity: 'success',
          summary: 'Department deactivated',
          detail: `${department.name} was deactivated successfully.`
        });
      },
      error: (error) => {
        console.error('Error deactivating department:', error);
        this.messageService.add({
          severity: 'error',
          summary: 'Deactivation failed',
          detail: 'Unable to deactivate department. Please try again.'
        });
      }
    });
  }

  private restoreConfirmedDepartment(department: Department): void {
    this.departmentService.restoreDepartment(department.id).subscribe({
      next: () => {
        this.loadDepartments();
        this.messageService.add({
          severity: 'success',
          summary: 'Department restored',
          detail: `${department.name} was restored successfully.`
        });
      },
      error: (error) => {
        console.error('Error restoring department:', error);
        this.messageService.add({
          severity: 'error',
          summary: 'Restore failed',
          detail: 'Unable to restore department. Please try again.'
        });
      }
    });
  }

  clearFieldError(field: 'name' | 'code'): void {
    this.formErrors.update((errors) => ({ ...errors, [field]: '' }));
  }

  private clearFormErrors(): void {
    this.formErrors.set({ name: '', code: '' });
  }

  private setFormErrors(error: HttpErrorResponse): void {
    const response = error.error as Record<string, unknown> | null;
    this.formErrors.set({
      name: this.getFieldError(response?.['name']),
      code: this.getFieldError(response?.['code'])
    });
  }

  private getFieldError(value: unknown): string {
    if (Array.isArray(value)) {
      return value
        .filter((message): message is string => typeof message === 'string')
        .join(' ');
    }

    return typeof value === 'string' ? value : '';
  }
}
