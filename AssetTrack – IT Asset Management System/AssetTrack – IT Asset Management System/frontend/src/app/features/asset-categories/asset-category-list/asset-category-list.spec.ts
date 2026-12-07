import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { AssetCategory } from '../../../models/asset-category.model';
import { AssetCategoryService } from '../../../services/asset-category.service';
import { AssetCategoryList } from './asset-category-list';

describe('AssetCategoryList', () => {
  const category: AssetCategory = {
    id: 4, name: 'Computers', code: 'COMP', description: 'Computing equipment',
    is_active: true, created_at: '', updated_at: ''
  };

  function createList(overrides: Record<string, unknown> = {}) {
    const categoryService = {
      getCategories: vi.fn(() => of([category])),
      createCategory: vi.fn(() => of(category)),
      updateCategory: vi.fn(() => of(category)),
      deactivateCategory: vi.fn(() => of({ message: 'deactivated' })),
      restoreCategory: vi.fn(() => of(category)),
      ...overrides
    } as unknown as AssetCategoryService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    const confirmationService = { confirm: vi.fn() } as unknown as ConfirmationService;
    return {
      list: new AssetCategoryList(categoryService, messageService, confirmationService),
      categoryService, messageService, confirmationService
    };
  }

  it('loads categories and maps all status filters to the API', () => {
    const { list, categoryService } = createList();
    list.ngOnInit();
    list.onStatusChange({ target: { value: 'inactive' } } as unknown as Event);
    list.onStatusChange({ target: { value: 'all' } } as unknown as Event);
    expect(categoryService.getCategories).toHaveBeenNthCalledWith(1, 'active', '');
    expect(categoryService.getCategories).toHaveBeenNthCalledWith(2, 'inactive', '');
    expect(categoryService.getCategories).toHaveBeenNthCalledWith(3, 'all', '');
    list.ngOnDestroy();
  });

  it('debounces search and sends the term to the backend', () => {
    const { list, categoryService } = createList();
    list.ngOnInit();
    vi.useFakeTimers();
    list.onSearchChange({ target: { value: 'comp' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    expect(categoryService.getCategories).toHaveBeenLastCalledWith('active', 'comp');
    vi.useRealTimers();
    list.ngOnDestroy();
  });

  it('creates and edits using the category API and maps field validation errors', () => {
    const failure = new HttpErrorResponse({ error: { name: ['Name is already used.'] } });
    const { list, categoryService } = createList({
      createCategory: vi.fn(() => throwError(() => failure))
    });
    list.showDialog.set(true);
    list.saveCategory(category);
    expect(list.showDialog()).toBe(true);
    expect(list.formErrors().name).toBe('Name is already used.');
    expect(categoryService.createCategory).toHaveBeenCalledWith(category);

    list.selectedCategory.set(category);
    list.saveCategory(category);
    expect(categoryService.updateCategory).toHaveBeenCalledWith(category.id, category);
  });

  it('waits for confirmation before deactivate and restore requests', () => {
    const { list, categoryService, confirmationService } = createList();
    list.ngOnInit();
    list.deactivateCategory(category);
    expect(categoryService.deactivateCategory).not.toHaveBeenCalled();
    vi.mocked(confirmationService.confirm).mock.calls[0][0].accept?.();
    expect(categoryService.deactivateCategory).toHaveBeenCalledWith(category.id);

    list.restoreCategory({ ...category, is_active: false });
    vi.mocked(confirmationService.confirm).mock.calls[1][0].accept?.();
    expect(categoryService.restoreCategory).toHaveBeenCalledWith(category.id);
    list.ngOnDestroy();
  });
});
