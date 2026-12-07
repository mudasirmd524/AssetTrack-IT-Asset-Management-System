import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { AssetCategory } from '../../../models/asset-category.model';
import { Asset } from '../../../models/asset.model';
import { AssetCategoryService } from '../../../services/asset-category.service';
import { AssetService } from '../../../services/asset.service';
import { AssetList } from './asset-list';

describe('AssetList', () => {
  const category: AssetCategory = {
    id: 3, name: 'Laptop', code: 'LAP', description: '',
    is_active: true, created_at: '', updated_at: ''
  };
  const asset: Asset = {
    id: 12, asset_tag: 'AST-0012', name: 'Work laptop', category: 3,
    brand: 'Acme', model: 'Book 5', serial_number: 'SER-12',
    purchase_date: '2025-03-01', purchase_cost: '750.00', vendor: '',
    invoice_number: '', warranty_start_date: null, warranty_end_date: null,
    description: '', status: 'available', is_active: true, created_at: '', updated_at: ''
  };

  function createList(overrides: Record<string, unknown> = {}) {
    const assetService = {
      getAssets: vi.fn(() => of([asset])),
      createAsset: vi.fn(() => of(asset)),
      updateAsset: vi.fn(() => of(asset)),
      deactivateAsset: vi.fn(() => of({ message: 'deactivated' })),
      restoreAsset: vi.fn(() => of(asset)),
      ...overrides
    } as unknown as AssetService;
    const categoryService = {
      getCategories: vi.fn(() => of([category]))
    } as unknown as AssetCategoryService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    const confirmationService = { confirm: vi.fn() } as unknown as ConfirmationService;
    return {
      list: new AssetList(assetService, categoryService, messageService, confirmationService),
      assetService, categoryService, messageService, confirmationService
    };
  }

  it('loads categories and assets and sends record status/category to the API', () => {
    const { list, assetService, categoryService } = createList();
    list.ngOnInit();
    expect(categoryService.getCategories).toHaveBeenCalledWith('all');
    expect(assetService.getAssets).toHaveBeenCalledWith('active', '', null);
    list.onRecordStatusChange({ target: { value: 'all' } } as unknown as Event);
    list.onCategoryChange({ target: { value: '3' } } as unknown as Event);
    expect(assetService.getAssets).toHaveBeenLastCalledWith('all', '', 3);
    list.ngOnDestroy();
  });

  it('debounces search, applies lifecycle filtering locally, and resolves category names', () => {
    const { list, assetService } = createList();
    list.ngOnInit();
    vi.useFakeTimers();
    list.onSearchChange({ target: { value: 'acme' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    expect(assetService.getAssets).toHaveBeenLastCalledWith('active', 'acme', null);
    vi.useRealTimers();

    list.onLifecycleChange({ target: { value: 'retired' } } as unknown as Event);
    expect(list.visibleAssets()).toEqual([]);
    expect(list.categoryName(3)).toBe('Laptop');
    list.ngOnDestroy();
  });

  it('creates and edits assets and preserves API validation errors in the dialog', () => {
    const failure = new HttpErrorResponse({ error: {
      serial_number: ['Serial number already exists.'],
      warranty_end_date: ['Warranty end date cannot be earlier than the start date.']
    } });
    const { list, assetService } = createList({
      createAsset: vi.fn(() => throwError(() => failure))
    });
    list.showDialog.set(true);
    list.saveAsset(asset);
    expect(list.showDialog()).toBe(true);
    expect(list.formErrors().serial_number).toBe('Serial number already exists.');
    expect(list.formErrors().warranty_end_date).toContain('earlier');
    expect(assetService.createAsset).toHaveBeenCalledWith(asset);

    list.selectedAsset.set(asset);
    list.saveAsset(asset);
    expect(assetService.updateAsset).toHaveBeenCalledWith(asset.id, asset);
  });

  it('uses confirmation before DELETE deactivation and PATCH restore', () => {
    const { list, assetService, confirmationService } = createList();
    list.ngOnInit();
    list.deactivateAsset(asset);
    expect(assetService.deactivateAsset).not.toHaveBeenCalled();
    vi.mocked(confirmationService.confirm).mock.calls[0][0].accept?.();
    expect(assetService.deactivateAsset).toHaveBeenCalledWith(asset.id);

    list.restoreAsset({ ...asset, is_active: false });
    vi.mocked(confirmationService.confirm).mock.calls[1][0].accept?.();
    expect(assetService.restoreAsset).toHaveBeenCalledWith(asset.id);
    list.ngOnDestroy();
  });
});
