import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AssetAllocation } from '../../../models/asset-allocation.model';
import { AssetAllocationService } from '../../../services/asset-allocation.service';
import { ReturnForm } from './return-form';

describe('ReturnForm', () => {
  const allocation: AssetAllocation = {
    id: 10, asset: 3, asset_tag: 'AST-0003', asset_name: 'Office Laptop',
    employee: 5, employee_id: 'EMP005', employee_name: 'Maya Rao',
    assigned_date: '2026-02-01', expected_return_date: '2026-03-01',
    returned_date: null, status: 'allocated', notes: '', created_at: '', updated_at: ''
  };

  function createForm(
    detail = of(allocation),
    returnAllocation = vi.fn(() => of({ ...allocation, status: 'returned' as const }))
  ) {
    const service = {
      getAllocation: vi.fn(() => detail),
      returnAllocation
    } as unknown as AssetAllocationService;
    const form = new ReturnForm(service);
    form.allocationId = allocation.id;
    return { form, service };
  }

  it('loads allocation details for the read-only return summary', () => {
    const { form, service } = createForm();
    form.loadAllocation();
    expect(service.getAllocation).toHaveBeenCalledWith(allocation.id);
    expect(form.allocation()).toEqual(allocation);
    expect(form.loading()).toBe(false);
  });

  it('posts the existing return payload and emits dialog success events', () => {
    const { form, service } = createForm();
    const closed = vi.fn();
    const saved = vi.fn();
    form.visibleChange.subscribe(closed);
    form.saved.subscribe(saved);
    form.loadAllocation();
    form.returnedDate = '2026-02-20';
    form.returnNotes = '  Returned in good condition  ';
    form.saveReturn();
    expect(service.returnAllocation).toHaveBeenCalledWith(allocation.id, {
      returned_date: '2026-02-20', notes: 'Returned in good condition'
    });
    expect(closed).toHaveBeenCalledWith(false);
    expect(saved).toHaveBeenCalled();
  });

  it('does not submit a return when the allocation was already returned', () => {
    const returned = { ...allocation, status: 'returned' as const, returned_date: '2026-02-20' };
    const { form, service } = createForm(of(returned));
    form.loadAllocation();
    expect(form.statusError).toContain('already been returned');
    form.saveReturn();
    expect(service.returnAllocation).not.toHaveBeenCalled();
  });

  it('validates returned date and displays backend errors', () => {
    const failure = new HttpErrorResponse({ error: {
      returned_date: ['Returned date cannot be earlier than assigned date.']
    } });
    const { form, service } = createForm(of(allocation), vi.fn(() => throwError(() => failure)));
    form.loadAllocation();
    form.returnedDate = '2026-01-31';
    form.saveReturn();
    expect(service.returnAllocation).not.toHaveBeenCalled();
    expect(form.returnedDateError).toContain('earlier');
    form.returnedDate = '2026-02-05';
    form.saveReturn();
    expect(service.returnAllocation).toHaveBeenCalled();
    expect(form.returnedDateError).toContain('earlier');
  });
});
