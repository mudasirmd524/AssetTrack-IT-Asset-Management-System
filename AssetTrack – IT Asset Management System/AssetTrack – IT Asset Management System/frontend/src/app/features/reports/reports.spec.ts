import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AssetCategoryService } from '../../services/asset-category.service';
import { AssetService } from '../../services/asset.service';
import { DepartmentService } from '../../services/department.service';
import { EmployeeService } from '../../services/employee.service';
import { ReportsService } from '../../services/reports.service';
import { Reports } from './reports';

describe('Reports', () => {
  const pageOne = {
    count: 11,
    next: 'http://api.test/reports/asset-inventory/?page=2',
    previous: null,
    results: [{
      id: 1, asset_tag: 'AST-001', name: 'Laptop', category: 'Computers', brand: 'Lenovo', model: 'T14',
      serial_number: 'SN-1', purchase_date: '2026-01-02', purchase_cost: '1200.00', vendor: 'Vendor A',
      warranty_end_date: null, status: 'available'
    }]
  };

  function setup(
    getReport: (...args: any[]) => any = vi.fn(() => of(pageOne)),
    exportExcel: (...args: any[]) => any = vi.fn(() => of(new Blob(['xlsx'])))
  ) {
    TestBed.configureTestingModule({
      imports: [Reports],
      providers: [
        { provide: ReportsService, useValue: { getReport, exportExcel } },
        { provide: AssetCategoryService, useValue: { getCategories: vi.fn(() => of([])) } },
        { provide: EmployeeService, useValue: { getEmployees: vi.fn(() => of([])) } },
        { provide: DepartmentService, useValue: { getDepartments: vi.fn(() => of([])) } },
        { provide: AssetService, useValue: { getAssets: vi.fn(() => of([])) } }
      ]
    });
    TestBed.overrideComponent(Reports, {
      set: {
        template: `
          <p>{{ reportResponse()?.count ?? 0 }} matching records</p>
          @for (row of reportResponse()?.results ?? []; track $index) {
            <span>{{ row.asset_tag }} {{ formatCell(row, 'name') }}</span>
          }
          @if (reportResponse()?.results?.length === 0) {
            <p>{{ emptyMessage() }}</p>
          }
          @if (loadError()) { <p>{{ loadError() }}</p> }
          <p>Showing {{ rangeStart() }}-{{ rangeEnd() }} of {{ reportResponse()?.count ?? 0 }} records</p>
        `
      }
    });
    const fixture = TestBed.createComponent(Reports);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, getReport, exportExcel };
  }

  it('loads Asset Inventory on initialization and renders API table rows/count', () => {
    const getReport = vi.fn(() => of(pageOne));
    const { fixture } = setup(getReport);
    expect(getReport).toHaveBeenCalledWith('asset-inventory', expect.objectContaining({ search: '' }), 1, 10);
    expect(fixture.nativeElement.textContent).toContain('AST-001');
    expect(fixture.nativeElement.textContent).toContain('Laptop');
    expect(fixture.nativeElement.textContent).toContain('Showing 1-10 of 11 records');
    fixture.destroy();
  });

  it('switches reports and submits then clears filters', () => {
    const getReport = vi.fn(() => of(pageOne));
    const { component, fixture } = setup(getReport);
    component.onReportChange('allocation');
    expect(getReport).toHaveBeenLastCalledWith('allocation', expect.any(Object), 1, 10);
    component.allocationFilters.status = 'returned';
    component.searchTerm = 'EMP-001';
    component.onGenerateReport();
    expect(getReport).toHaveBeenLastCalledWith('allocation', expect.objectContaining({
      status: 'returned', search: 'EMP-001'
    }), 1, 10);
    component.clearFilters();
    expect(component.searchTerm).toBe('');
    expect(component.allocationFilters.status).toBe('');
    expect(getReport).toHaveBeenLastCalledWith('allocation', expect.objectContaining({ status: '', search: '' }), 1, 10);
    fixture.destroy();
  });

  it('uses server-side page navigation and retains report filters', () => {
    const secondPage = { ...pageOne, next: null, previous: 'http://api.test/?page=1' };
    const getReport = vi.fn()
      .mockReturnValueOnce(of(pageOne))
      .mockReturnValueOnce(of(secondPage));
    const { component, fixture } = setup(getReport);
    component.inventoryFilters.brand = 'Lenovo';
    component.nextPage();
    expect(getReport).toHaveBeenLastCalledWith('asset-inventory', expect.objectContaining({ brand: 'Lenovo' }), 2, 10);
    expect(component.currentPage()).toBe(2);
    expect(component.reportResponse()).toEqual(secondPage);
    fixture.destroy();
  });

  it('shows and clears a table error on retry', () => {
    const getReport = vi.fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValueOnce(of(pageOne));
    const { component, fixture } = setup(getReport);
    expect(component.loadError()).toContain('could not be loaded');
    component.retryReport();
    expect(component.loadError()).toBe('');
    expect(component.reportResponse()).toEqual(pageOne);
    fixture.destroy();
  });

  it('shows empty results and displays backend filter validation errors', () => {
    const emptyPage = { count: 0, next: null, previous: null, results: [] };
    const getReport = vi.fn()
      .mockReturnValueOnce(of(emptyPage))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({
        status: 400,
        error: { purchase_date_to: ['Purchase date to must be on or after purchase date from.'] }
      })));
    const { component, fixture } = setup(getReport);
    expect(fixture.nativeElement.textContent).toContain('No assets match these filters.');
    component.inventoryFilters.purchase_date_from = new Date(2026, 2, 2);
    component.inventoryFilters.purchase_date_to = new Date(2026, 1, 1);
    component.onGenerateReport();
    expect(getReport).toHaveBeenCalledTimes(2);
    expect(getReport).toHaveBeenLastCalledWith('asset-inventory', expect.objectContaining({
      purchase_date_from: '2026-03-02', purchase_date_to: '2026-02-01'
    }), 1, 10);
    expect(component.loadError()).toContain('purchase_date_to: Purchase date to must be on or after');
    fixture.destroy();
  });

  it('requests and downloads the active report as Excel', () => {
    const exportExcel = vi.fn(() => of(new Blob(['xlsx'])));
    const { component, fixture } = setup(vi.fn(() => of(pageOne)), exportExcel);
    const createObjectUrl = vi.fn(() => 'blob:report');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectUrl });
    component.inventoryFilters.brand = 'Lenovo';
    component.exportExcel();
    expect(exportExcel).toHaveBeenCalledWith('asset-inventory', expect.objectContaining({ brand: 'Lenovo' }));
    expect(createObjectUrl).toHaveBeenCalledOnce();
    fixture.destroy();
  });
});
