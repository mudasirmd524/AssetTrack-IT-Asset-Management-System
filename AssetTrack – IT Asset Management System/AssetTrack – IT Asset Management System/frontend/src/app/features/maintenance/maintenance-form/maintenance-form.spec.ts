import { HttpErrorResponse } from '@angular/common/http';
import { SimpleChange } from '@angular/core';
import { ConfirmationService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';

import { Asset } from '../../../models/asset.model';
import { AssetMaintenance, CreateAssetMaintenance } from '../../../models/maintenance.model';
import { AssetService } from '../../../services/asset.service';
import { MaintenanceService } from '../../../services/maintenance.service';
import { MaintenanceForm } from './maintenance-form';

describe('MaintenanceForm', () => {
  const availableAsset: Asset = {
    id: 7, asset_tag: 'AST-0007', name: 'Laptop', category: 2, brand: 'Acme', model: 'A1',
    serial_number: null, purchase_date: null, purchase_cost: null, vendor: '', invoice_number: '',
    warranty_start_date: null, warranty_end_date: null, description: '', status: 'available',
    is_active: true, created_at: '', updated_at: ''
  };
  const openRecord: AssetMaintenance = {
    id: 12, asset: 7, asset_tag: 'AST-0007', asset_name: 'Laptop', issue_title: 'Fan repair',
    description: 'Noise', reported_date: '2026-12-01', status: 'open', vendor: 'Repair Co',
    cost: '50.00', completed_date: null, notes: 'Urgent', created_at: '', updated_at: ''
  };

  function createForm(
    assetsResponse = of([availableAsset]),
    response = of({} as never)
  ) {
    const assetService = { getAssets: vi.fn(() => assetsResponse) } as unknown as AssetService;
    const maintenanceService = {
      createMaintenance: vi.fn(() => response),
      updateMaintenance: vi.fn(() => response)
    } as unknown as MaintenanceService;
    const confirmationService = { confirm: vi.fn() } as unknown as ConfirmationService;
    const form = new MaintenanceForm(assetService, maintenanceService, confirmationService);
    return { form, assetService, maintenanceService, confirmationService };
  }

  it('loads only active available assets through AssetService and builds the conventional option label', () => {
    const unavailable = { ...availableAsset, id: 8, status: 'under_maintenance' as const };
    const inactive = { ...availableAsset, id: 9, is_active: false };
    const { form, assetService } = createForm(of([availableAsset, unavailable, inactive]));
    form.loadAssets();
    expect(assetService.getAssets).toHaveBeenCalledWith('active');
    expect(form.assets()).toHaveLength(1);
    expect(form.assets()[0]).toMatchObject({ id: 7, display_label: 'AST-0007 — Laptop' });
  });

  it('validates required fields and rejects a negative cost without calling the API', () => {
    const { form, maintenanceService } = createForm();
    form.assetId = 7;
    form.issueTitle = 'Repair';
    form.reportedDate = '2026-12-06';
    form.cost = '-1';
    form.saveMaintenance();
    expect(form.validationError('cost')).toContain('non-negative');
    expect(maintenanceService.createMaintenance).not.toHaveBeenCalled();
  });

  it('submits trimmed values without a user-selected status, closes and resets on success', () => {
    const { form, maintenanceService } = createForm();
    form.assetId = 7;
    form.issueTitle = '  Screen repair  ';
    form.reportedDate = '2026-12-06';
    form.description = '  cracked panel ';
    form.vendor = ' Shop ';
    form.cost = '45.00';
    form.notes = '  Handle carefully ';
    const saved = vi.fn();
    const visibleChange = vi.fn();
    form.saved.subscribe(saved);
    form.visibleChange.subscribe(visibleChange);

    form.saveMaintenance();

    expect(maintenanceService.createMaintenance).toHaveBeenCalledWith({
      asset: 7,
      issue_title: 'Screen repair',
      reported_date: '2026-12-06',
      description: 'cracked panel',
      vendor: 'Shop',
      cost: '45.00',
      notes: 'Handle carefully'
    } satisfies CreateAssetMaintenance);
    expect(saved).toHaveBeenCalledOnce();
    expect(visibleChange).toHaveBeenCalledWith(false);
    expect(form.issueTitle).toBe('');
    expect(form.assetId).toBeNull();
  });

  it('keeps the dialog open and values intact while showing backend field validation errors', () => {
    const error = new HttpErrorResponse({ error: { issue_title: ['Issue title already exists.'] } });
    const { form } = createForm(of([availableAsset]), throwError(() => error));
    form.visible = true;
    form.assetId = 7;
    form.issueTitle = 'Repair';
    form.reportedDate = '2026-12-06';
    const failed = vi.fn();
    form.requestFailed.subscribe(failed);

    form.saveMaintenance();

    expect(form.validationError('issue_title')).toBe('Issue title already exists.');
    expect(form.issueTitle).toBe('Repair');
    expect(form.visible).toBe(true);
    expect(failed).toHaveBeenCalledOnce();
  });

  it('blocks a second submission while the create request is pending', () => {
    const pending = new Subject<never>();
    const { form, maintenanceService } = createForm(of([availableAsset]), pending.asObservable());
    form.assetId = 7;
    form.issueTitle = 'Repair';
    form.reportedDate = '2026-12-06';

    form.saveMaintenance();
    form.saveMaintenance();

    expect(form.submitting()).toBe(true);
    expect(maintenanceService.createMaintenance).toHaveBeenCalledOnce();
    pending.complete();
  });

  it('clears a backend field error when that field changes', () => {
    const error = new HttpErrorResponse({ error: { vendor: ['Vendor is invalid.'] } });
    const { form } = createForm(of([availableAsset]), throwError(() => error));
    form.assetId = 7;
    form.issueTitle = 'Repair';
    form.reportedDate = '2026-12-06';
    form.saveMaintenance();
    form.clearFieldError('vendor');
    expect(form.validationError('vendor')).toBe('');
  });

  it('reloads assets when the dialog opens', () => {
    const { form, assetService } = createForm();
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    expect(assetService.getAssets).toHaveBeenCalledWith('active');
    expect(form.assets()).toHaveLength(1);
  });

  it('populates the shared form with the selected record values for editing', () => {
    const { form, assetService } = createForm();
    form.record = openRecord;
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    expect(form.issueTitle).toBe('Fan repair');
    expect(form.reportedDate).toBe('2026-12-01');
    expect(form.description).toBe('Noise');
    expect(form.vendor).toBe('Repair Co');
    expect(form.cost).toBe('50.00');
    expect(form.notes).toBe('Urgent');
    expect(form.statusOptions().map((option) => option.value)).toEqual(['open', 'in_progress']);
    expect(assetService.getAssets).not.toHaveBeenCalled();
  });

  it('offers only In Progress and Completed when editing an in_progress record', () => {
    const { form } = createForm();
    form.record = { ...openRecord, status: 'in_progress' };
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    expect(form.statusOptions().map((option) => option.value)).toEqual(['in_progress', 'completed']);
  });

  it('PATCHes a valid forward transition from open to in_progress', () => {
    const { form, maintenanceService, confirmationService } = createForm();
    form.record = openRecord;
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    form.onStatusChange('in_progress');
    form.saveMaintenance();
    expect(maintenanceService.updateMaintenance).toHaveBeenCalledWith(12, expect.objectContaining({
      issue_title: 'Fan repair', status: 'in_progress'
    }));
    expect(confirmationService.confirm).not.toHaveBeenCalled();
  });

  it('rejects backward and skipped status transitions', () => {
    const { form, maintenanceService } = createForm();
    form.record = { ...openRecord, status: 'in_progress' };
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    form.onStatusChange('open');
    expect(form.maintenanceStatus).toBe('in_progress');
    form.maintenanceStatus = 'open';
    form.saveMaintenance();
    expect(maintenanceService.updateMaintenance).not.toHaveBeenCalled();

    form.record = openRecord;
    form.onStatusChange('completed');
    expect(form.maintenanceStatus).toBe('open');
    form.maintenanceStatus = 'completed';
    form.saveMaintenance();
    expect(maintenanceService.updateMaintenance).not.toHaveBeenCalled();
  });

  it('requires confirmation before PATCHing completion and sends the required completed_date', () => {
    const { form, maintenanceService, confirmationService } = createForm();
    const inProgress = { ...openRecord, status: 'in_progress' as const };
    form.record = inProgress;
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    form.onStatusChange('completed');
    form.saveMaintenance();

    expect(confirmationService.confirm).toHaveBeenCalledWith(expect.objectContaining({
      header: 'Complete Maintenance',
      acceptLabel: 'Complete'
    }));
    expect(maintenanceService.updateMaintenance).not.toHaveBeenCalled();
    const confirmation = vi.mocked(confirmationService.confirm).mock.calls[0][0];
    confirmation.accept?.();
    expect(maintenanceService.updateMaintenance).toHaveBeenCalledWith(12, expect.objectContaining({
      status: 'completed', completed_date: expect.any(String)
    }));
  });

  it('requires completed_date before asking to submit the completed transition', () => {
    const { form, maintenanceService, confirmationService } = createForm();
    form.record = { ...openRecord, status: 'in_progress' };
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    form.onStatusChange('completed');
    form.completedDate = '';
    form.saveMaintenance();
    expect(form.validationError('completed_date')).toBe('A completed date is required.');
    expect(confirmationService.confirm).not.toHaveBeenCalled();
    expect(maintenanceService.updateMaintenance).not.toHaveBeenCalled();
  });

  it('rejects a completed date earlier than reported_date before confirmation or API submission', () => {
    const { form, maintenanceService, confirmationService } = createForm();
    form.record = { ...openRecord, status: 'in_progress' };
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    form.onStatusChange('completed');
    form.completedDate = '2026-11-30';
    form.saveMaintenance();
    expect(form.validationError('completed_date')).toBe('Completed date cannot be before the reported date.');
    expect(confirmationService.confirm).not.toHaveBeenCalled();
    expect(maintenanceService.updateMaintenance).not.toHaveBeenCalled();
  });

  it('does not allow a completed record to be edited or submitted', () => {
    const { form, maintenanceService } = createForm();
    form.record = { ...openRecord, status: 'completed', completed_date: '2026-12-05' };
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    form.issueTitle = 'Attempted edit';
    form.saveMaintenance();
    expect(form.issueTitle).toBe('Attempted edit');
    expect(maintenanceService.updateMaintenance).not.toHaveBeenCalled();
  });
});
