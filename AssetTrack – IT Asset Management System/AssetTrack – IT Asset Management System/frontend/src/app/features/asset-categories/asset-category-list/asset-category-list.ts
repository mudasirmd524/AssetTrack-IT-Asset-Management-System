import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { Observable, Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';

import { AssetCategory } from '../../../models/asset-category.model';
import { AssetCategoryService } from '../../../services/asset-category.service';
import { AssetCategoryForm } from '../asset-category-form/asset-category-form';

type CategoryField = 'name' | 'code' | 'description' | 'is_active';

@Component({
  selector: 'app-asset-category-list',
  standalone: true,
  imports: [TableModule, ToastModule, ConfirmDialogModule, AssetCategoryForm],
  providers: [MessageService, ConfirmationService],
  templateUrl: './asset-category-list.html',
  styleUrl: './asset-category-list.scss'
})
export class AssetCategoryList implements OnInit, OnDestroy {
  readonly categories = signal<AssetCategory[]>([]);
  readonly loading = signal(false);
  readonly showDialog = signal(false);
  readonly selectedCategory = signal<AssetCategory | null>(null);
  readonly formErrors = signal({ name: '', code: '', description: '', is_active: '' });
  statusFilter = 'active';
  searchTerm = '';

  private readonly searchChanges = new Subject<string>();
  private searchSubscription?: Subscription;
  private listRequest?: Subscription;

  constructor(
    private categoryService: AssetCategoryService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.searchSubscription = this.searchChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => this.loadCategories());
    this.loadCategories();
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.listRequest?.unsubscribe();
  }

  loadCategories(): void {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.listRequest = this.categoryService
      .getCategories(this.statusFilter, this.searchTerm)
      .subscribe({
        next: (categories) => {
          this.categories.set(categories);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error loading asset categories:', error);
          this.loading.set(false);
          this.showError(this.errorDetail(error, 'Asset categories could not be loaded.'));
        }
      });
  }

  onSearchChange(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.searchChanges.next(this.searchTerm);
  }

  onStatusChange(event: Event): void {
    this.statusFilter = (event.target as HTMLSelectElement).value;
    this.loadCategories();
  }

  openAddDialog(): void {
    this.selectedCategory.set(null);
    this.clearFormErrors();
    this.showDialog.set(true);
  }

  openEditDialog(category: AssetCategory): void {
    this.selectedCategory.set(category);
    this.clearFormErrors();
    this.showDialog.set(true);
  }

  saveCategory(category: Partial<AssetCategory>): void {
    this.clearFormErrors();
    const selected = this.selectedCategory();
    const request = selected
      ? this.categoryService.updateCategory(selected.id, category)
      : this.categoryService.createCategory(category);
    request.subscribe({
      next: () => {
        this.showDialog.set(false);
        this.selectedCategory.set(null);
        this.loadCategories();
        this.messageService.add({
          severity: 'success',
          summary: selected ? 'Category updated' : 'Category created',
          detail: 'Asset category was saved successfully.'
        });
      },
      error: (error: HttpErrorResponse) => {
        this.setFormErrors(error);
        this.messageService.add({
          severity: 'error',
          summary: 'Could not save category',
          detail: this.errorDetail(error, 'Correct the highlighted fields and try again.')
        });
      }
    });
  }

  deactivateCategory(category: AssetCategory): void {
    this.confirmationService.confirm({
      header: 'Deactivate Category',
      message: `Are you sure you want to deactivate ${category.name}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Deactivate',
      rejectLabel: 'Cancel',
      accept: () => this.changeCategoryStatus(category, false)
    });
  }

  restoreCategory(category: AssetCategory): void {
    this.confirmationService.confirm({
      header: 'Restore Category',
      message: `Are you sure you want to restore ${category.name}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Restore',
      rejectLabel: 'Cancel',
      accept: () => this.changeCategoryStatus(category, true)
    });
  }

  clearFieldError(field: CategoryField): void {
    this.formErrors.update((errors) => ({ ...errors, [field]: '' }));
  }

  private changeCategoryStatus(category: AssetCategory, active: boolean): void {
    const request: Observable<unknown> = active
      ? this.categoryService.restoreCategory(category.id)
      : this.categoryService.deactivateCategory(category.id);
    request.subscribe({
      next: () => {
        this.loadCategories();
        this.messageService.add({
          severity: 'success',
          summary: active ? 'Category restored' : 'Category deactivated',
          detail: `${category.name} was ${active ? 'restored' : 'deactivated'} successfully.`
        });
      },
      error: (error: HttpErrorResponse) => {
        this.showError(this.errorDetail(error, `Unable to ${active ? 'restore' : 'deactivate'} category.`));
      }
    });
  }

  private clearFormErrors(): void {
    this.formErrors.set({ name: '', code: '', description: '', is_active: '' });
  }

  private setFormErrors(error: HttpErrorResponse): void {
    const response = error.error as Record<string, unknown> | null;
    this.formErrors.set({
      name: this.fieldError(response?.['name']),
      code: this.fieldError(response?.['code']),
      description: this.fieldError(response?.['description']),
      is_active: this.fieldError(response?.['is_active'])
    });
  }

  private fieldError(value: unknown): string {
    if (Array.isArray(value)) return value.filter((message): message is string => typeof message === 'string').join(' ');
    return typeof value === 'string' ? value : '';
  }

  private errorDetail(error: HttpErrorResponse, fallback: string): string {
    const detail = error.error?.detail;
    return typeof detail === 'string' ? detail : fallback;
  }

  private showError(detail: string): void {
    this.messageService.add({ severity: 'error', summary: 'Request failed', detail });
  }
}
