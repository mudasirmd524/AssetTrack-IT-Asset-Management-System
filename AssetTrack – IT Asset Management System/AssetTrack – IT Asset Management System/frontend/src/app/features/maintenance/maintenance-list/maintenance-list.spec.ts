import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';

import { AssetMaintenance } from '../../../models/maintenance.model';
import { AssetService } from '../../../services/asset.service';
import { MaintenanceService } from '../../../services/maintenance.service';
import { MaintenanceList } from './maintenance-list';

describe('MaintenanceList', () => {
  const openRecord: AssetMaintenance = {
    id: 1, asset: 10, asset_tag: 'AST-0010', asset_name: 'Office Laptop',
    issue_title: 'Fan replacement', description: 'Overheating', reported_date: '2026-12-01',
    status: 'open', vendor: 'Repair Partner', cost: '125.50', completed_date: null,
    notes: '', created_at: '', updated_at: ''
  };
  const completedRecord: AssetMaintenance = {
    ...openRecord, id: 2, asset: 11, asset_tag: 'AST-0011', asset_name: 'Office Monitor',
    issue_title: 'Panel repair', status: 'completed', completed_date: '2026-12-05'
  };

  function createList(getMaintenance = vi.fn(() => of([openRecord, completedRecord]))) {
    const service = { getMaintenance } as unknown as MaintenanceService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    return { list: new MaintenanceList(service, messageService), service, messageService };
  }

  it('loads and renders maintenance records with View for all and Edit only for active records', async () => {
    const getMaintenance = vi.fn(() => of([openRecord, completedRecord]));
    TestBed.configureTestingModule({
      imports: [MaintenanceList],
      providers: [
        { provide: MaintenanceService, useValue: { getMaintenance } },
        { provide: AssetService, useValue: { getAssets: () => of([]) } },
        { provide: ConfirmationService, useValue: { confirm: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(MaintenanceList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getMaintenance).toHaveBeenCalledWith('', 'all');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    for (const heading of [
      'Asset Tag', 'Asset Name', 'Issue Title', 'Reported Date', 'Status',
      'Vendor', 'Cost', 'Completed Date', 'Actions'
    ]) expect(text).toContain(heading);
    expect(text).toContain('AST-0010');
    expect(text).toContain('Fan replacement');
    expect(text).toContain('125.5');
    expect(text).toContain('AST-0011');
    expect(fixture.nativeElement.querySelectorAll('.view-action').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.edit-action').length).toBe(1);
  });

  it('debounces search requests by 300ms', () => {
    const { list, service } = createList();
    vi.useFakeTimers();
    list.ngOnInit();
    list.onSearchChange({ target: { value: 'fan' } } as unknown as Event);
    vi.advanceTimersByTime(299);
    expect(service.getMaintenance).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(service.getMaintenance).toHaveBeenLastCalledWith('fan', 'all');
    vi.useRealTimers();
    list.ngOnDestroy();
  });

  it('reloads records when a status filter is selected', () => {
    const { list, service } = createList();
    list.onStatusChange({ target: { value: 'in_progress' } } as unknown as Event);
    expect(service.getMaintenance).toHaveBeenCalledWith('', 'in_progress');
    expect(list.statusFilter).toBe('in_progress');
  });

  it('exposes the loading state while the list request is pending', () => {
    const request = new Subject<AssetMaintenance[]>();
    const getMaintenance = vi.fn(() => request.asObservable());
    const { list } = createList(getMaintenance);
    list.loadMaintenance();
    expect(list.loading()).toBe(true);
    request.next([openRecord]);
    request.complete();
    expect(list.loading()).toBe(false);
    expect(list.records()).toEqual([openRecord]);
  });

  it('shows the API error and sends it to Toast', () => {
    const error = new HttpErrorResponse({ error: { detail: 'Maintenance API unavailable.' } });
    const { list, messageService } = createList(vi.fn(() => throwError(() => error)));
    list.loadMaintenance();
    expect(list.loading()).toBe(false);
    expect(list.loadError()).toBe('Maintenance API unavailable.');
    expect(messageService.add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'error', detail: 'Maintenance API unavailable.'
    }));
  });

  it('opens the create dialog instead of showing an informational placeholder', () => {
    const { list, messageService } = createList();
    list.createMaintenance();
    expect(list.createDialogVisible()).toBe(true);
    expect(messageService.add).not.toHaveBeenCalled();
  });

  it('opens the selected record for editing and refreshes with a success Toast after save', () => {
    const getMaintenance = vi.fn(() => of([openRecord]));
    const { list, messageService } = createList(getMaintenance);
    list.editMaintenance(openRecord);
    expect(list.selectedRecord()).toBe(openRecord);
    list.createDialogVisible.set(true);
    list.onMaintenanceSaved('updated');
    expect(list.createDialogVisible()).toBe(false);
    expect(list.selectedRecord()).toBeNull();
    expect(getMaintenance).toHaveBeenCalledTimes(1);
    expect(messageService.add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'success', summary: 'Maintenance updated'
    }));
  });

  it('does not open an edit dialog for completed records', () => {
    const { list } = createList();
    list.editMaintenance(completedRecord);
    expect(list.createDialogVisible()).toBe(false);
    expect(list.selectedRecord()).toBeNull();
  });

  it('opens the read-only history dialog for the selected row', () => {
    const { list, messageService } = createList();
    list.viewMaintenance(openRecord);
    expect(list.historyDialogVisible()).toBe(true);
    expect(list.historyRecord()).toBe(openRecord);
    expect(messageService.add).not.toHaveBeenCalled();
  });
});
