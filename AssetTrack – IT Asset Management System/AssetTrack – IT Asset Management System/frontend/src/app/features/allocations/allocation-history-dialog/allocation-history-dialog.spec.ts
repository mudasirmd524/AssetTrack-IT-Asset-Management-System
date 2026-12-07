import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';

import { AssetAllocation } from '../../../models/asset-allocation.model';
import { AssetAllocationService } from '../../../services/asset-allocation.service';
import { AllocationHistoryDialog } from './allocation-history-dialog';

describe('AllocationHistoryDialog', () => {
  const firstRecord: AssetAllocation = {
    id: 12, asset: 7, asset_tag: 'AST-0007', asset_name: 'Workstation',
    employee: 2, employee_id: 'EMP-002', employee_name: 'Asha Patel',
    assigned_date: '2026-12-05', expected_return_date: null, returned_date: null,
    status: 'allocated', notes: '', created_at: '', updated_at: ''
  };
  const priorRecord: AssetAllocation = {
    ...firstRecord, id: 9, employee: 1, employee_id: 'EMP-001', employee_name: 'Noah Reed',
    assigned_date: '2026-12-01', expected_return_date: '2026-12-04',
    returned_date: '2026-12-04', status: 'returned'
  };

  function createFixture(getAssetHistory = vi.fn(() => of([firstRecord, priorRecord]))) {
    TestBed.configureTestingModule({
      imports: [AllocationHistoryDialog],
      providers: [{ provide: AssetAllocationService, useValue: { getAssetHistory } }]
    });
    const fixture = TestBed.createComponent(AllocationHistoryDialog);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('assetId', 7);
    fixture.componentRef.setInput('assetTag', 'AST-0007');
    fixture.componentRef.setInput('assetName', 'Workstation');
    fixture.detectChanges();
    return { fixture, dialog: fixture.componentInstance, getAssetHistory };
  }

  it('fetches by the selected asset ID and displays all returned records newest first', () => {
    const getAssetHistory = vi.fn(() => of([priorRecord, firstRecord]));
    const { fixture, dialog } = createFixture(getAssetHistory);
    expect(getAssetHistory).toHaveBeenCalledWith(7);
    expect(dialog.history().map((item) => item.id)).toEqual([firstRecord.id, priorRecord.id]);
    const text = document.body.textContent ?? fixture.nativeElement.textContent;
    expect(text).toContain('Asset Allocation History');
    expect(text).toContain('AST-0007');
    expect(text).toContain('Workstation');
    expect(text).toContain('EMP-002');
    expect(text).toContain('EMP-001');
    expect(text).toContain('Asha Patel');
    expect(text).toContain('Noah Reed');
    expect(text).toContain('2026-12-05');
    expect(text).toContain('2026-12-04');
    expect(text).toContain('Allocated');
    expect(text).toContain('Returned');
    expect(text).toContain('—');
    expect(document.body.querySelector('.return-button, .delete-button, .edit-button')).toBeNull();
  });

  it('shows a loading state while the history request is pending', () => {
    const request = new Subject<AssetAllocation[]>();
    const getAssetHistory = vi.fn(() => request.asObservable());
    TestBed.configureTestingModule({
      imports: [AllocationHistoryDialog],
      providers: [{ provide: AssetAllocationService, useValue: { getAssetHistory } }]
    });
    const fixture = TestBed.createComponent(AllocationHistoryDialog);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('assetId', 7);
    fixture.componentRef.setInput('assetTag', 'AST-0007');
    fixture.componentRef.setInput('assetName', 'Workstation');
    fixture.detectChanges();
    expect(getAssetHistory).toHaveBeenCalledWith(7);
    expect(fixture.componentInstance.loading()).toBe(true);
    expect(document.body.querySelector('[aria-label="Loading asset allocation history"]')).toBeTruthy();
    request.next([firstRecord]);
    request.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  it('shows an empty state when the asset has no allocation records', () => {
    const { fixture } = createFixture(vi.fn(() => of([])));
    expect(document.body.textContent).toContain('No allocation history found for this asset.');
    fixture.destroy();
  });

  it('shows an error state when the history request fails', () => {
    const { fixture, dialog } = createFixture(vi.fn(() => throwError(() => new Error('offline'))));
    expect(dialog.loadError()).toContain('could not be loaded');
    expect(document.body.textContent).toContain('Asset allocation history could not be loaded.');
    fixture.destroy();
  });

  it('closes the dialog and emits the visibility change', () => {
    const { fixture, dialog } = createFixture();
    const visibleChange = vi.fn();
    dialog.visibleChange.subscribe(visibleChange);
    dialog.closeDialog();
    expect(dialog.visible).toBe(false);
    expect(visibleChange).toHaveBeenCalledWith(false);
    fixture.destroy();
  });
});
