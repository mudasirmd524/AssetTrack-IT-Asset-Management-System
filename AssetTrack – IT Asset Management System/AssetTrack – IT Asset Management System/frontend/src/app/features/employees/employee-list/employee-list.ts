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
import { Employee } from '../../../models/employee.model';
import { DepartmentService } from '../../../services/department.service';
import { DesignationService } from '../../../services/designation.service';
import { EmployeeService } from '../../../services/employee.service';
import { EmployeeForm } from '../employee-form/employee-form';

type EmployeeField =
  | 'employee_id'
  | 'first_name'
  | 'last_name'
  | 'email'
  | 'phone'
  | 'department'
  | 'designation'
  | 'joining_date'
  | 'is_active';

@Component({
  selector: 'app-employee-list',
  standalone: true,
  imports: [TableModule, ToastModule, ConfirmDialogModule, EmployeeForm],
  providers: [MessageService, ConfirmationService],
  templateUrl: './employee-list.html',
  styleUrl: './employee-list.scss'
})
export class EmployeeList implements OnInit, OnDestroy {
  readonly employees = signal<Employee[]>([]);
  readonly departments = signal<Department[]>([]);
  readonly designations = signal<Designation[]>([]);
  readonly formErrors = signal({
    employee_id: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    department: '',
    designation: '',
    joining_date: '',
    is_active: ''
  });

  readonly showDialog = signal(false);
  readonly selectedEmployee = signal<Employee | null>(null);
  statusFilter = 'active';
  searchTerm = '';

  private readonly searchChanges = new Subject<string>();
  private searchSubscription?: Subscription;
  private employeeRequest?: Subscription;
  private designationOptionsRequest?: Subscription;

  constructor(
    private employeeService: EmployeeService,
    private departmentService: DepartmentService,
    private designationService: DesignationService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.searchSubscription = this.searchChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => this.loadEmployees());

    this.loadEmployees();
    this.loadDepartments();
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.employeeRequest?.unsubscribe();
    this.designationOptionsRequest?.unsubscribe();
  }

  loadEmployees(): void {
    this.employeeRequest?.unsubscribe();
    this.employeeRequest = this.employeeService
      .getEmployees(this.statusFilter, this.searchTerm)
      .subscribe({
        next: (employees) => this.employees.set(employees),
        error: (error) => {
          console.error('Error fetching employees:', error);
          this.showError('Employees could not be loaded.');
        }
      });
  }

  loadDepartments(): void {
    this.departmentService.getDepartments('active').subscribe({
      next: (departments) => this.departments.set(departments),
      error: (error) => {
        console.error('Error fetching active departments:', error);
        this.showError('Departments could not be loaded.');
      }
    });
  }

  loadDesignationsForDepartment(departmentId: number | null): void {
    this.designationOptionsRequest?.unsubscribe();
    this.designations.set([]);

    if (departmentId === null) {
      return;
    }

    this.designationOptionsRequest = this.designationService
      .getActiveDesignationsForDepartment(departmentId)
      .subscribe({
        next: (designations) => this.designations.set(designations),
        error: (error) => {
          console.error('Error fetching department designations:', error);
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
    this.loadEmployees();
  }

  openAddDialog(): void {
    this.selectedEmployee.set(null);
    this.designations.set([]);
    this.clearFormErrors();
    this.showDialog.set(true);
  }

  openEditDialog(employee: Employee): void {
    this.selectedEmployee.set(employee);
    this.clearFormErrors();
    this.loadDesignationsForDepartment(employee.department);
    this.showDialog.set(true);
  }

  onDepartmentChanged(departmentId: number | null): void {
    this.clearFieldError('department');
    this.clearFieldError('designation');
    this.loadDesignationsForDepartment(departmentId);
  }

  saveEmployee(employee: Employee): void {
    this.clearFormErrors();
    const selectedEmployee = this.selectedEmployee();
    const request = selectedEmployee
      ? this.employeeService.updateEmployee(selectedEmployee.id, employee)
      : this.employeeService.createEmployee(employee);
    const summary = selectedEmployee ? 'Employee updated' : 'Employee created';

    request.subscribe({
      next: () => {
        this.showDialog.set(false);
        this.selectedEmployee.set(null);
        this.loadEmployees();
        this.messageService.add({
          severity: 'success',
          summary,
          detail: 'Employee was saved successfully.'
        });
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error saving employee:', error);
        this.setFormErrors(error);
        this.messageService.add({
          severity: 'error',
          summary: 'Could not save employee',
          detail: this.errorDetail(error, 'Correct the highlighted fields and try again.')
        });
      }
    });
  }

  deactivateEmployee(employee: Employee): void {
    this.confirmationService.confirm({
      header: 'Deactivate Employee',
      message: 'Are you sure you want to deactivate this employee?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Deactivate',
      rejectLabel: 'Cancel',
      accept: () => this.changeEmployeeStatus(employee, false)
    });
  }

  restoreEmployee(employee: Employee): void {
    this.confirmationService.confirm({
      header: 'Restore Employee',
      message: 'Are you sure you want to restore this employee?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Restore',
      rejectLabel: 'Cancel',
      accept: () => this.changeEmployeeStatus(employee, true)
    });
  }

  departmentName(employee: Employee): string {
    return employee.department_name;
  }

  designationName(employee: Employee): string {
    return employee.designation_name;
  }

  clearFieldError(field: EmployeeField): void {
    this.formErrors.update((errors) => ({ ...errors, [field]: '' }));
  }

  private changeEmployeeStatus(employee: Employee, isActive: boolean): void {
    const request: Observable<unknown> = isActive
      ? this.employeeService.restoreEmployee(employee.id)
      : this.employeeService.deactivateEmployee(employee.id);

    request.subscribe({
      next: () => {
        this.loadEmployees();
        this.messageService.add({
          severity: 'success',
          summary: isActive ? 'Employee restored' : 'Employee deactivated',
          detail: `${employee.first_name} ${employee.last_name} was ${isActive ? 'restored' : 'deactivated'} successfully.`
        });
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error changing employee status:', error);
        this.showError(this.errorDetail(error, 'Unable to update employee status.'));
      }
    });
  }

  private clearFormErrors(): void {
    this.formErrors.set({
      employee_id: '', first_name: '', last_name: '', email: '', phone: '',
      department: '', designation: '', joining_date: '', is_active: ''
    });
  }

  private setFormErrors(error: HttpErrorResponse): void {
    const response = error.error as Record<string, unknown> | null;
    this.formErrors.set({
      employee_id: this.fieldError(response?.['employee_id']),
      first_name: this.fieldError(response?.['first_name']),
      last_name: this.fieldError(response?.['last_name']),
      email: this.fieldError(response?.['email']),
      phone: this.fieldError(response?.['phone']),
      department: this.fieldError(response?.['department']),
      designation: this.fieldError(response?.['designation']),
      joining_date: this.fieldError(response?.['joining_date']),
      is_active: this.fieldError(response?.['is_active'])
    });
  }

  private fieldError(value: unknown): string {
    if (Array.isArray(value)) {
      return value
        .filter((message): message is string => typeof message === 'string')
        .join(' ');
    }
    return typeof value === 'string' ? value : '';
  }

  private errorDetail(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    return typeof detail === 'string' ? detail : fallback;
  }

  private showError(detail: string): void {
    this.messageService.add({ severity: 'error', summary: 'Request failed', detail });
  }
}
