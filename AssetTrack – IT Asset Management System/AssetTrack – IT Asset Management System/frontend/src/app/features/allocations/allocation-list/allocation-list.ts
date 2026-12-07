import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';

import { AssetAllocation } from '../../../models/asset-allocation.model';
import { Employee } from '../../../models/employee.model';
import { AssetAllocationService } from '../../../services/asset-allocation.service';
import { EmployeeService } from '../../../services/employee.service';
import { AssignmentForm } from '../assignment-form/assignment-form';
import { AllocationHistoryDialog } from '../allocation-history-dialog/allocation-history-dialog';
import { ReturnForm } from '../return-form/return-form';

@Component({
  selector: 'app-allocation-list',
  standalone: true,
  imports: [TableModule, ToastModule, AssignmentForm, ReturnForm, AllocationHistoryDialog],
  providers: [MessageService],
  templateUrl: './allocation-list.html',
  styleUrl: './allocation-list.scss'
})
export class AllocationList implements OnInit, OnDestroy {
  readonly allocations = signal<AssetAllocation[]>([]);
  readonly employees = signal<Employee[]>([]);
  readonly loading = signal(false);
  readonly employeesLoading = signal(false);
  readonly assignmentDialogVisible = signal(false);
  readonly returnDialogVisible = signal(false);
  readonly historyDialogVisible = signal(false);
  readonly selectedAllocation = signal<AssetAllocation | null>(null);

  searchTerm = '';
  statusFilter = '';
  employeeFilter: number | null = null;

  private readonly searchChanges = new Subject<string>();
  private searchSubscription?: Subscription;
  private allocationsRequest?: Subscription;

  constructor(
    private allocationService: AssetAllocationService,
    private employeeService: EmployeeService,
    private messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.searchSubscription = this.searchChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => this.loadAllocations());
    this.loadEmployees();
    this.loadAllocations();
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.allocationsRequest?.unsubscribe();
  }

  loadAllocations(): void {
    this.allocationsRequest?.unsubscribe();
    this.loading.set(true);
    this.allocationsRequest = this.allocationService
      .getAllocations(this.searchTerm, this.statusFilter, this.employeeFilter)
      .subscribe({
        next: (allocations) => {
          this.allocations.set(allocations);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error loading allocations:', error);
          this.loading.set(false);
          this.showError(this.errorDetail(error, 'Allocations could not be loaded.'));
        }
      });
  }

  loadEmployees(): void {
    this.employeesLoading.set(true);
    this.employeeService.getEmployees('all').subscribe({
      next: (employees) => {
        this.employees.set(employees);
        this.employeesLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading employees for allocation filter:', error);
        this.employeesLoading.set(false);
        this.showError('Employees could not be loaded for filtering.');
      }
    });
  }

  onSearchChange(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.searchChanges.next(this.searchTerm);
  }

  onStatusChange(event: Event): void {
    this.statusFilter = (event.target as HTMLSelectElement).value;
    this.loadAllocations();
  }

  onEmployeeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.employeeFilter = value ? Number(value) : null;
    this.loadAllocations();
  }

  employeeLabel(employee: Employee): string {
    return `${employee.employee_id} — ${employee.first_name} ${employee.last_name}`;
  }

  assignAsset(): void {
    this.assignmentDialogVisible.set(true);
  }

  returnAllocation(allocation: AssetAllocation): void {
    this.selectedAllocation.set(allocation);
    this.returnDialogVisible.set(true);
  }

  openAssetHistory(allocation: AssetAllocation): void {
    this.selectedAllocation.set(allocation);
    this.historyDialogVisible.set(true);
  }

  onAllocationCreated(): void {
    this.assignmentDialogVisible.set(false);
    this.loadAllocations();
    this.messageService.add({
      severity: 'success',
      summary: 'Asset assigned',
      detail: 'The asset was assigned successfully.'
    });
  }

  onAllocationReturned(): void {
    this.returnDialogVisible.set(false);
    this.loadAllocations();
    this.messageService.add({
      severity: 'success',
      summary: 'Asset returned',
      detail: `${this.selectedAllocation()?.asset_tag ?? 'Asset'} was returned successfully.`
    });
    this.selectedAllocation.set(null);
  }

  onDialogFailure(detail: string): void {
    this.showError(detail);
  }

  private errorDetail(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    return typeof detail === 'string' ? detail : fallback;
  }

  private showError(detail: string): void {
    this.messageService.add({ severity: 'error', summary: 'Request failed', detail });
  }
}
