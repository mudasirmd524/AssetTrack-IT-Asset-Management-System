import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';

import {
  AllocationReportRow,
  ReportColumn,
  ReportOption,
  ReportPage,
  ReportQueryParams,
  ReportRow,
  ReportType
} from '../../models/report.model';
import { AssetCategoryService } from '../../services/asset-category.service';
import { AssetService } from '../../services/asset.service';
import { DepartmentService } from '../../services/department.service';
import { EmployeeService } from '../../services/employee.service';
import { ReportsService } from '../../services/reports.service';

interface SelectOption<T = string | number> {
  label: string;
  value: T;
}

interface AssetInventoryFilters {
  category: number | null;
  brand: string;
  status: string;
  purchase_date_from: Date | null;
  purchase_date_to: Date | null;
  vendor: string;
}

interface AllocationFilters {
  employee_id: string;
  department_id: number | null;
  asset_id: number | null;
  status: string;
  assigned_date_from: Date | null;
  assigned_date_to: Date | null;
  expected_return_date: Date | null;
  returned_date_from: Date | null;
  returned_date_to: Date | null;
}

interface MaintenanceFilters {
  asset_id: number | null;
  status: string;
  vendor: string;
  reported_date_from: Date | null;
  reported_date_to: Date | null;
  completed_date_from: Date | null;
  completed_date_to: Date | null;
  cost_from: number | null;
  cost_to: number | null;
}

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [
    ButtonModule,
    DatePickerModule,
    FormsModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectButtonModule,
    SelectModule,
    TableModule,
    Tag,
    ToastModule
  ],
  providers: [MessageService],
  templateUrl: './reports.html',
  styleUrl: './reports.scss'
})
export class Reports implements OnInit, OnDestroy {
  readonly reportOptions: ReportOption[] = [
    { label: 'Asset Inventory', value: 'asset-inventory' },
    { label: 'Allocation', value: 'allocation' },
    { label: 'Maintenance', value: 'maintenance' }
  ];
  readonly activeReport = signal<ReportType>('asset-inventory');
  readonly reportResponse = signal<ReportPage<ReportRow> | null>(null);
  readonly loading = signal(false);
  readonly exportLoading = signal(false);
  readonly loadError = signal('');
  readonly currentPage = signal(1);
  readonly pageSize = 10;
  readonly categoryOptions = signal<SelectOption<number>[]>([]);
  readonly employeeOptions = signal<SelectOption<string>[]>([]);
  readonly departmentOptions = signal<SelectOption<number>[]>([]);
  readonly assetOptions = signal<SelectOption<number>[]>([]);

  searchTerm = '';
  inventoryFilters: AssetInventoryFilters = this.emptyInventoryFilters();
  allocationFilters: AllocationFilters = this.emptyAllocationFilters();
  maintenanceFilters: MaintenanceFilters = this.emptyMaintenanceFilters();

  readonly lifecycleStatusOptions: SelectOption[] = [
    { label: 'All statuses', value: '' },
    { label: 'Available', value: 'available' },
    { label: 'Allocated', value: 'allocated' },
    { label: 'Under Maintenance', value: 'under_maintenance' },
    { label: 'Retired', value: 'retired' },
    { label: 'Lost', value: 'lost' }
  ];
  readonly allocationStatusOptions: SelectOption[] = [
    { label: 'All statuses', value: '' },
    { label: 'Allocated', value: 'allocated' },
    { label: 'Returned', value: 'returned' }
  ];
  readonly maintenanceStatusOptions: SelectOption[] = [
    { label: 'All statuses', value: '' },
    { label: 'Open', value: 'open' },
    { label: 'In Progress', value: 'in_progress' },
    { label: 'Completed', value: 'completed' }
  ];

  private reportRequest?: Subscription;
  private exportRequest?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private requestedPage = 1;
  private categoriesRequested = false;
  private allocationOptionsRequested = false;
  private assetsRequested = false;

  constructor(
    private reportsService: ReportsService,
    private categoryService: AssetCategoryService,
    private employeeService: EmployeeService,
    private departmentService: DepartmentService,
    private assetService: AssetService,
    private messageService: MessageService,
    private destroyRef: DestroyRef
  ) {}

  ngOnInit(): void {
    this.ensureCategoriesLoaded();
    this.loadReport(1);
  }

  ngOnDestroy(): void {
    this.reportRequest?.unsubscribe();
    this.exportRequest?.unsubscribe();
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  onReportChange(report: ReportType): void {
    if (!report || report === this.activeReport()) return;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.activeReport.set(report);
    this.reportResponse.set(null);
    this.currentPage.set(1);
    this.loadError.set('');
    if (report === 'asset-inventory') this.ensureCategoriesLoaded();
    if (report === 'allocation') this.ensureAllocationOptionsLoaded();
    if (report === 'maintenance') this.ensureAssetsLoaded();
    this.loadReport(1);
  }

  onSearchChange(value: string): void {
    this.searchTerm = value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadReport(1), 300);
  }

  onGenerateReport(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.loadReport(1);
  }

  clearFilters(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const report = this.activeReport();
    if (report === 'asset-inventory') this.inventoryFilters = this.emptyInventoryFilters();
    if (report === 'allocation') this.allocationFilters = this.emptyAllocationFilters();
    if (report === 'maintenance') this.maintenanceFilters = this.emptyMaintenanceFilters();
    this.searchTerm = '';
    this.loadReport(1);
  }

  loadReport(page = this.requestedPage): void {
    const filters = this.currentQueryParams();
    this.reportRequest?.unsubscribe();
    this.requestedPage = page;
    this.loading.set(true);
    this.loadError.set('');
    const report = this.activeReport();
    this.reportRequest = this.reportsService.getReport<ReportRow>(report, filters, page, this.pageSize).subscribe({
      next: (response) => {
        this.reportResponse.set(response);
        this.currentPage.set(page);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.loadError.set(this.errorMessage(error, 'The report could not be loaded.'));
        this.showToast('error', 'Report failed', this.loadError());
      }
    });
  }

  retryReport(): void {
    this.loadReport(this.requestedPage);
  }

  previousPage(): void {
    if (this.reportResponse()?.previous && !this.loading()) {
      this.loadReport(this.currentPage() - 1);
    }
  }

  nextPage(): void {
    if (this.reportResponse()?.next && !this.loading()) {
      this.loadReport(this.currentPage() + 1);
    }
  }

  exportExcel(): void {
    if (this.exportLoading()) return;
    this.exportLoading.set(true);
    this.exportRequest?.unsubscribe();
    const report = this.activeReport();
    this.exportRequest = this.reportsService.exportExcel(report, this.currentQueryParams()).subscribe({
      next: (blob) => {
        this.downloadExcel(blob, this.exportFilename(report));
        this.exportLoading.set(false);
        this.showToast('success', 'Export ready', 'The Excel report was downloaded.');
      },
      error: (error: HttpErrorResponse) => {
        this.exportLoading.set(false);
        this.showToast('error', 'Export failed', this.errorMessage(error, 'The Excel report could not be downloaded.'));
      }
    });
  }

  columns(): ReportColumn[] {
    switch (this.activeReport()) {
      case 'asset-inventory':
        return [
          { field: 'asset_tag', header: 'Asset Tag' },
          { field: 'name', header: 'Asset Name' },
          { field: 'category', header: 'Category' },
          { field: 'brand', header: 'Brand' },
          { field: 'model', header: 'Model' },
          { field: 'serial_number', header: 'Serial Number' },
          { field: 'purchase_date', header: 'Purchase Date' },
          { field: 'purchase_cost', header: 'Purchase Cost' },
          { field: 'vendor', header: 'Vendor' },
          { field: 'warranty_end_date', header: 'Warranty End Date' },
          { field: 'status', header: 'Status' }
        ];
      case 'allocation':
        return [
          { field: 'id', header: 'Allocation ID' },
          { field: 'asset_tag', header: 'Asset Tag' },
          { field: 'asset_name', header: 'Asset Name' },
          { field: 'employee_display', header: 'Employee' },
          { field: 'department', header: 'Department' },
          { field: 'designation', header: 'Designation' },
          { field: 'assigned_date', header: 'Assigned Date' },
          { field: 'expected_return_date', header: 'Expected Return Date' },
          { field: 'returned_date', header: 'Actual Return Date' },
          { field: 'status', header: 'Status' },
          { field: 'notes', header: 'Notes' }
        ];
      case 'maintenance':
        return [
          { field: 'maintenance_id', header: 'Maintenance ID' },
          { field: 'asset_tag', header: 'Asset Tag' },
          { field: 'asset_name', header: 'Asset Name' },
          { field: 'category', header: 'Category' },
          { field: 'issue_title', header: 'Issue Title' },
          { field: 'description', header: 'Description' },
          { field: 'reported_date', header: 'Reported Date' },
          { field: 'maintenance_status', header: 'Status' },
          { field: 'vendor', header: 'Vendor' },
          { field: 'cost', header: 'Cost' },
          { field: 'completed_date', header: 'Completed Date' },
          { field: 'notes', header: 'Notes' }
        ];
    }
  }

  reportTitle(): string {
    return this.reportOptions.find((option) => option.value === this.activeReport())?.label ?? 'Report';
  }

  emptyMessage(): string {
    if (this.activeReport() === 'allocation') return 'No allocation history matches these filters.';
    if (this.activeReport() === 'maintenance') return 'No maintenance records match these filters.';
    return 'No assets match these filters.';
  }

  rangeStart(): number {
    const count = this.reportResponse()?.count ?? 0;
    return count === 0 ? 0 : (this.currentPage() - 1) * this.pageSize + 1;
  }

  rangeEnd(): number {
    return Math.min(this.currentPage() * this.pageSize, this.reportResponse()?.count ?? 0);
  }

  isStatusField(field: string): boolean {
    return field === 'status' || field === 'maintenance_status';
  }

  formatCell(row: ReportRow, field: string): string {
    const value = this.valueFor(row, field);
    if (value === null || value === undefined || value === '') return '\u2014';
    if (['purchase_date', 'warranty_end_date', 'assigned_date', 'expected_return_date',
      'returned_date', 'reported_date', 'completed_date'].includes(field)) {
      return this.formatDate(String(value));
    }
    if (field === 'purchase_cost' || field === 'cost') {
      const amount = Number(value);
      return Number.isFinite(amount)
        ? new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR' }).format(amount)
        : String(value);
    }
    return String(value);
  }

  statusLabel(row: ReportRow): string {
    const field = this.activeReport() === 'maintenance' ? 'maintenance_status' : 'status';
    const status = String(this.valueFor(row, field) ?? '');
    const labels: Record<string, string> = {
      available: 'Available', allocated: 'Allocated', under_maintenance: 'Under Maintenance',
      retired: 'Retired', lost: 'Lost', returned: 'Returned', open: 'Open',
      in_progress: 'In Progress', completed: 'Completed'
    };
    return labels[status] ?? status;
  }

  statusSeverity(row: ReportRow): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    const status = String(this.valueFor(row, this.activeReport() === 'maintenance' ? 'maintenance_status' : 'status') ?? '');
    if (status === 'available' || status === 'returned' || status === 'completed') return 'success';
    if (status === 'allocated' || status === 'open') return 'info';
    if (status === 'under_maintenance' || status === 'in_progress') return 'warn';
    if (status === 'retired' || status === 'lost') return 'danger';
    return 'secondary';
  }

  private currentQueryParams(): ReportQueryParams {
    const filters: Record<string, string | number | null | undefined> =
      this.activeReport() === 'asset-inventory'
        ? {
            category: this.inventoryFilters.category,
            brand: this.inventoryFilters.brand,
            status: this.inventoryFilters.status,
            purchase_date_from: this.toApiDate(this.inventoryFilters.purchase_date_from),
            purchase_date_to: this.toApiDate(this.inventoryFilters.purchase_date_to),
            vendor: this.inventoryFilters.vendor
          }
        : this.activeReport() === 'allocation'
          ? {
              employee_id: this.allocationFilters.employee_id,
              department_id: this.allocationFilters.department_id,
              asset_id: this.allocationFilters.asset_id,
              status: this.allocationFilters.status,
              assigned_date_from: this.toApiDate(this.allocationFilters.assigned_date_from),
              assigned_date_to: this.toApiDate(this.allocationFilters.assigned_date_to),
              expected_return_date: this.toApiDate(this.allocationFilters.expected_return_date),
              returned_date_from: this.toApiDate(this.allocationFilters.returned_date_from),
              returned_date_to: this.toApiDate(this.allocationFilters.returned_date_to)
            }
          : {
              asset_id: this.maintenanceFilters.asset_id,
              status: this.maintenanceFilters.status,
              vendor: this.maintenanceFilters.vendor,
              reported_date_from: this.toApiDate(this.maintenanceFilters.reported_date_from),
              reported_date_to: this.toApiDate(this.maintenanceFilters.reported_date_to),
              completed_date_from: this.toApiDate(this.maintenanceFilters.completed_date_from),
              completed_date_to: this.toApiDate(this.maintenanceFilters.completed_date_to),
              cost_from: this.maintenanceFilters.cost_from,
              cost_to: this.maintenanceFilters.cost_to
            };
    filters['search'] = this.searchTerm;
    return filters;
  }

  private toApiDate(value: Date | null): string | null {
    if (!value || Number.isNaN(value.getTime())) return null;
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private formatDate(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const date = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
  }

  private valueFor(row: ReportRow, field: string): unknown {
    if (field === 'employee_display') {
      const allocation = row as AllocationReportRow;
      return `${allocation.employee_name} (${allocation.employee_id})`;
    }
    return (row as unknown as Record<string, unknown>)[field];
  }

  private downloadExcel(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  private exportFilename(report: ReportType): string {
    if (report === 'asset-inventory') return 'Asset_Inventory_Report.xlsx';
    if (report === 'allocation') return 'Allocation_Report.xlsx';
    return 'Maintenance_Report.xlsx';
  }

  private ensureCategoriesLoaded(): void {
    if (this.categoriesRequested) return;
    this.categoriesRequested = true;
    this.categoryService.getCategories('active').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (categories) => {
        this.categoryOptions.set(categories.map((category) => ({ label: category.name, value: category.id })));
      },
      error: (error: HttpErrorResponse) => {
        this.categoriesRequested = false;
        this.showToast('error', 'Filters unavailable', this.errorMessage(error, 'Categories could not be loaded.'));
      }
    });
  }

  private ensureAllocationOptionsLoaded(): void {
    if (!this.allocationOptionsRequested) {
      this.allocationOptionsRequested = true;
      this.employeeService.getEmployees('active').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (employees) => {
          this.employeeOptions.set(employees.map((employee) => ({
            label: `${employee.employee_id} - ${employee.first_name} ${employee.last_name}`,
            value: employee.employee_id
          })));
        },
        error: (error: HttpErrorResponse) => {
          this.allocationOptionsRequested = false;
          this.showToast('error', 'Filters unavailable', this.errorMessage(error, 'Employees could not be loaded.'));
        }
      });
      this.departmentService.getDepartments('active').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (departments) => {
          this.departmentOptions.set(departments.map((department) => ({ label: department.name, value: department.id })));
        },
        error: (error: HttpErrorResponse) => {
          this.showToast('error', 'Filters unavailable', this.errorMessage(error, 'Departments could not be loaded.'));
        }
      });
    }
    this.ensureAssetsLoaded();
  }

  private ensureAssetsLoaded(): void {
    if (this.assetsRequested) return;
    this.assetsRequested = true;
    this.assetService.getAssets('active').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (assets) => {
        this.assetOptions.set(assets.map((asset) => ({
          label: `${asset.asset_tag || `Asset ${asset.id}`} - ${asset.name}`,
          value: asset.id
        })));
      },
      error: (error: HttpErrorResponse) => {
        this.assetsRequested = false;
        this.showToast('error', 'Filters unavailable', this.errorMessage(error, 'Assets could not be loaded.'));
      }
    });
  }

  private emptyInventoryFilters(): AssetInventoryFilters {
    return { category: null, brand: '', status: '', purchase_date_from: null, purchase_date_to: null, vendor: '' };
  }

  private emptyAllocationFilters(): AllocationFilters {
    return {
      employee_id: '', department_id: null, asset_id: null, status: '', assigned_date_from: null,
      assigned_date_to: null, expected_return_date: null, returned_date_from: null, returned_date_to: null
    };
  }

  private emptyMaintenanceFilters(): MaintenanceFilters {
    return {
      asset_id: null, status: '', vendor: '', reported_date_from: null, reported_date_to: null,
      completed_date_from: null, completed_date_to: null, cost_from: null, cost_to: null
    };
  }

  private errorMessage(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    if (typeof detail === 'string') return detail;
    if (error.error && typeof error.error === 'object') {
      const messages = Object.entries(error.error as Record<string, unknown>)
        .flatMap(([field, value]) => {
          const values = Array.isArray(value) ? value : [value];
          return values.map((message) => `${field}: ${String(message)}`);
        });
      if (messages.length) return messages.join(' ');
    }
    if (typeof error.error === 'string' && error.error.trim()) return error.error;
    return fallback;
  }

  private showToast(severity: 'success' | 'error', summary: string, detail: string): void {
    this.messageService.add({ severity, summary, detail });
  }
}
