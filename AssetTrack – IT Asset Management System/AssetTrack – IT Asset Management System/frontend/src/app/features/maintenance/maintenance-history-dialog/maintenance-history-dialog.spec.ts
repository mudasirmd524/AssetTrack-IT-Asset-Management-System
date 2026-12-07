import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';

import { AssetMaintenance } from '../../../models/maintenance.model';
import { MaintenanceService } from '../../../services/maintenance.service';
import { MaintenanceHistoryDialog } from './maintenance-history-dialog';

describe('MaintenanceHistoryDialog', () => {
  const newest: AssetMaintenance = {
    id: 8, asset: 7, asset_tag: 'AST-0007', asset_name: 'Laptop', issue_title: 'Battery replacement',
    description: 'Battery issue', reported_date: '2026-12-05', status: 'completed', vendor: 'Repair Co',
    cost: '75.00', completed_date: '2026-12-06', notes: 'Warranty', created_at: '', updated_at: ''
  };
  const older: AssetMaintenance = {
    ...newest, id: 4, issue_title: 'Keyboard repair', reported_date: '2026-11-22', status: 'open',
    completed_date: null, vendor: '', cost: null
  };

  function createFixture(getMaintenance = vi.fn(() => of([newest, older]))) {
    TestBed.configureTestingModule({
      imports: [MaintenanceHistoryDialog],
      providers: [{ provide: MaintenanceService, useValue: { getMaintenance } }]
    });
    const fixture = TestBed.createComponent(MaintenanceHistoryDialog);
    fixture.componentRef.setInput('record', newest);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    return { fixture, dialog: fixture.componentInstance, getMaintenance };
  }

  it('fetches history by asset ID and displays the selected record and all history newest first', () => {
    const getMaintenance = vi.fn(() => of([older, newest]));
    const { fixture, dialog } = createFixture(getMaintenance);
    expect(getMaintenance).toHaveBeenCalledWith('', '', 7);
    expect(dialog.history().map((item) => item.id)).toEqual([newest.id, older.id]);
    const text = document.body.textContent ?? '';
    for (const value of [
      'Maintenance Details & History', 'AST-0007', 'Laptop', 'Battery replacement',
      'Battery issue', '2026-12-05', 'Completed', 'Repair Co', '75', '2026-12-06',
      'Warranty', 'Keyboard repair', '2026-11-22', 'Open'
    ]) expect(text).toContain(value);
    expect(document.body.querySelector('.edit-action, .delete-action, .status-action')).toBeNull();
    fixture.destroy();
  });

  it('shows loading while the asset history request is pending', () => {
    const request = new Subject<AssetMaintenance[]>();
    const getMaintenance = vi.fn(() => request.asObservable());
    TestBed.configureTestingModule({
      imports: [MaintenanceHistoryDialog],
      providers: [{ provide: MaintenanceService, useValue: { getMaintenance } }]
    });
    const fixture = TestBed.createComponent(MaintenanceHistoryDialog);
    fixture.componentRef.setInput('record', newest);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    expect(fixture.componentInstance.loading()).toBe(true);
    expect(document.body.querySelector('[aria-label="Loading maintenance history"]')).toBeTruthy();
    request.next([newest]);
    request.complete();
    fixture.detectChanges();
    expect(fixture.componentInstance.loading()).toBe(false);
    fixture.destroy();
  });

  it('shows an empty history state', () => {
    const { fixture } = createFixture(vi.fn(() => of([])));
    expect(document.body.textContent).toContain('No maintenance history found for this asset.');
    fixture.destroy();
  });

  it('shows an error when the history request fails', () => {
    const { fixture, dialog } = createFixture(vi.fn(() => throwError(() => new Error('offline'))));
    expect(dialog.loadError()).toContain('could not be loaded');
    expect(document.body.textContent).toContain('Maintenance history could not be loaded. Please try again.');
    fixture.destroy();
  });

  it('closes and emits the visibility change', () => {
    const { fixture, dialog } = createFixture();
    const visibleChange = vi.fn();
    dialog.visibleChange.subscribe(visibleChange);
    dialog.closeDialog();
    expect(dialog.visible).toBe(false);
    expect(visibleChange).toHaveBeenCalledWith(false);
    fixture.destroy();
  });
});
