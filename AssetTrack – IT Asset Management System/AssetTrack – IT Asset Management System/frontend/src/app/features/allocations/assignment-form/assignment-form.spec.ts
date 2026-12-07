import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { Asset } from '../../../models/asset.model';
import { AssetAllocation } from '../../../models/asset-allocation.model';
import { Employee } from '../../../models/employee.model';
import { AssetService } from '../../../services/asset.service';
import { AssetAllocationService } from '../../../services/asset-allocation.service';
import { EmployeeService } from '../../../services/employee.service';
import { AssignmentForm } from './assignment-form';

describe('AssignmentForm', () => {
  const availableAsset: Asset = {
    id: 3, asset_tag: 'AST-0003', name: 'Office Laptop', category: 1,
    brand: 'Acme', model: 'Book', serial_number: 'S-3', purchase_date: null,
    purchase_cost: null, vendor: '', invoice_number: '', warranty_start_date: null,
    warranty_end_date: null, description: '', status: 'available', is_active: true,
    created_at: '', updated_at: ''
  };
  const employee: Employee = {
    id: 5, employee_id: 'EMP005', first_name: 'Maya', last_name: 'Rao',
    email: 'maya@example.com', phone: '', is_active: true, department: 2,
    department_name: 'Engineering', designation: 3, designation_name: 'Engineer',
    joining_date: '2024-01-01', created_at: '', updated_at: ''
  };
  const allocation = { id: 10 } as AssetAllocation;

  function createForm(createAllocation = vi.fn(() => of(allocation))) {
    const assetService = {
      getAssets: vi.fn(() => of([
        availableAsset,
        { ...availableAsset, id: 4, status: 'allocated' as const, asset_tag: 'AST-0004' },
        { ...availableAsset, id: 6, is_active: false, asset_tag: 'AST-0006' }
      ]))
    } as unknown as AssetService;
    const employeeService = {
      getEmployees: vi.fn(() => of([employee, { ...employee, id: 9, is_active: false }]))
    } as unknown as EmployeeService;
    const allocationService = { createAllocation } as unknown as AssetAllocationService;
    return { form: new AssignmentForm(assetService, employeeService, allocationService), assetService, employeeService, allocationService };
  }

  it('loads only active available assets and active employees', () => {
    const { form, assetService, employeeService } = createForm();
    form.loadChoices();
    expect(assetService.getAssets).toHaveBeenCalledWith('active');
    expect(employeeService.getEmployees).toHaveBeenCalledWith('active');
    expect(form.assets().map((item) => item.id)).toEqual([availableAsset.id]);
    expect(form.employees().map((item) => item.id)).toEqual([employee.id]);
    expect(form.lookupsLoading()).toBe(false);
  });

  it('validates required fields and expected date order', () => {
    const { form, allocationService } = createForm();
    form.saveAllocation();
    expect(allocationService.createAllocation).not.toHaveBeenCalled();
    expect(form.validationError('asset')).toBe('Asset is required.');
    form.assetId = availableAsset.id;
    form.employeeId = employee.id;
    form.assignedDate = '2026-02-10';
    form.expectedReturnDate = '2026-02-09';
    form.saveAllocation();
    expect(allocationService.createAllocation).not.toHaveBeenCalled();
    expect(form.validationError('expected_return_date')).toContain('earlier');
  });

  it('submits the existing payload and emits dialog success events', () => {
    const { form, allocationService } = createForm();
    const closed = vi.fn();
    const saved = vi.fn();
    form.visibleChange.subscribe(closed);
    form.saved.subscribe(saved);
    form.assetId = availableAsset.id;
    form.employeeId = employee.id;
    form.assignedDate = '2026-02-01';
    form.notes = '  Issued for project  ';
    form.saveAllocation();
    expect(allocationService.createAllocation).toHaveBeenCalledWith({
      asset: 3, employee: 5, assigned_date: '2026-02-01',
      expected_return_date: null, notes: 'Issued for project'
    });
    expect(closed).toHaveBeenCalledWith(false);
    expect(saved).toHaveBeenCalled();
  });

  it('maps backend field errors and leaves the dialog open', () => {
    const failure = new HttpErrorResponse({ error: {
      asset: ['This asset already has an active allocation.'],
      expected_return_date: ['Expected return date cannot be earlier than assigned date.']
    } });
    const { form, allocationService } = createForm(vi.fn(() => throwError(() => failure)));
    form.visible = true;
    form.assetId = 3;
    form.employeeId = 5;
    form.assignedDate = '2026-02-01';
    form.saveAllocation();
    expect(form.validationError('asset')).toContain('active allocation');
    expect(form.validationError('expected_return_date')).toContain('earlier');
    expect(form.visible).toBe(true);
    expect(allocationService.createAllocation).toHaveBeenCalled();
  });
});
