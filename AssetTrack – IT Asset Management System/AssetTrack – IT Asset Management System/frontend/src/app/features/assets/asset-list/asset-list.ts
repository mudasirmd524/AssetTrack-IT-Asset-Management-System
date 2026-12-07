import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { Observable, Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';

import { AssetCategory } from '../../../models/asset-category.model';
import { Asset, AssetLifecycleStatus } from '../../../models/asset.model';
import { AssetCategoryService } from '../../../services/asset-category.service';
import { AssetService } from '../../../services/asset.service';
import { AssetForm } from '../asset-form/asset-form';

type AssetField =
  | 'name' | 'category' | 'brand' | 'model' | 'serial_number' | 'purchase_date'
  | 'purchase_cost' | 'vendor' | 'invoice_number' | 'warranty_start_date'
  | 'warranty_end_date' | 'description' | 'status' | 'is_active';

@Component({
  selector: 'app-asset-list',
  standalone: true,
  imports: [TableModule, ToastModule, ConfirmDialogModule, AssetForm],
  providers: [MessageService, ConfirmationService],
  templateUrl: './asset-list.html',
  styleUrl: './asset-list.scss'
})
export class AssetList implements OnInit, OnDestroy {
  readonly assets = signal<Asset[]>([]);
  readonly categories = signal<AssetCategory[]>([]);
  readonly activeCategories = computed(() => this.categories().filter((category) => category.is_active));
  readonly visibleAssets = computed(() => {
    const lifecycle = this.lifecycleFilter;
    return lifecycle === 'all'
      ? this.assets()
      : this.assets().filter((asset) => asset.status === lifecycle);
  });
  readonly loading = signal(false);
  readonly showDialog = signal(false);
  readonly selectedAsset = signal<Asset | null>(null);
  readonly formErrors = signal<Record<AssetField, string>>(this.emptyErrors());

  statusFilter = 'active';
  lifecycleFilter: AssetLifecycleStatus | 'all' = 'all';
  categoryFilter: number | null = null;
  searchTerm = '';

  readonly lifecycleOptions = [
    { label: 'All lifecycle statuses', value: 'all' },
    { label: 'Available', value: 'available' },
    { label: 'Under Maintenance', value: 'under_maintenance' },
    { label: 'Retired', value: 'retired' },
    { label: 'Lost', value: 'lost' }
  ];

  private readonly searchChanges = new Subject<string>();
  private searchSubscription?: Subscription;
  private assetRequest?: Subscription;

  constructor(
    private assetService: AssetService,
    private categoryService: AssetCategoryService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.searchSubscription = this.searchChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => this.loadAssets());
    this.loadCategories();
    this.loadAssets();
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.assetRequest?.unsubscribe();
  }

  loadCategories(): void {
    this.categoryService.getCategories('all').subscribe({
      next: (categories) => this.categories.set(categories),
      error: (error: HttpErrorResponse) => {
        console.error('Error loading asset categories:', error);
        this.showError(this.errorDetail(error, 'Categories could not be loaded.'));
      }
    });
  }

  loadAssets(): void {
    this.assetRequest?.unsubscribe();
    this.loading.set(true);
    this.assetRequest = this.assetService
      .getAssets(this.statusFilter, this.searchTerm, this.categoryFilter)
      .subscribe({
        next: (assets) => {
          this.assets.set(assets);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error loading assets:', error);
          this.loading.set(false);
          this.showError(this.errorDetail(error, 'Assets could not be loaded.'));
        }
      });
  }

  onSearchChange(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.searchChanges.next(this.searchTerm);
  }

  onRecordStatusChange(event: Event): void {
    this.statusFilter = (event.target as HTMLSelectElement).value;
    this.loadAssets();
  }

  onCategoryChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.categoryFilter = value ? Number(value) : null;
    this.loadAssets();
  }

  onLifecycleChange(event: Event): void {
    this.lifecycleFilter = (event.target as HTMLSelectElement).value as AssetLifecycleStatus | 'all';
  }

  categoryName(categoryId: number): string {
    return this.categories().find((category) => category.id === categoryId)?.name ?? `#${categoryId}`;
  }

  formatCost(cost: string | number | null): string {
    if (cost == null || cost === '') return '—';
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(Number(cost));
  }

  lifecycleLabel(status: AssetLifecycleStatus): string {
    return this.lifecycleOptions.find((option) => option.value === status)?.label ?? status;
  }

  openAddDialog(): void {
    this.selectedAsset.set(null);
    this.clearFormErrors();
    this.showDialog.set(true);
  }

  openEditDialog(asset: Asset): void {
    this.selectedAsset.set(asset);
    this.clearFormErrors();
    this.showDialog.set(true);
  }

  saveAsset(asset: Partial<Asset>): void {
    this.clearFormErrors();
    const selected = this.selectedAsset();
    const request = selected
      ? this.assetService.updateAsset(selected.id, asset)
      : this.assetService.createAsset(asset);
    request.subscribe({
      next: () => {
        this.showDialog.set(false);
        this.selectedAsset.set(null);
        this.loadAssets();
        this.messageService.add({
          severity: 'success',
          summary: selected ? 'Asset updated' : 'Asset created',
          detail: 'Asset information was saved successfully.'
        });
      },
      error: (error: HttpErrorResponse) => {
        this.setFormErrors(error);
        this.messageService.add({
          severity: 'error',
          summary: 'Could not save asset',
          detail: this.errorDetail(error, 'Correct the highlighted fields and try again.')
        });
      }
    });
  }

  deactivateAsset(asset: Asset): void {
    this.confirmationService.confirm({
      header: 'Deactivate Asset',
      message: `Are you sure you want to deactivate ${asset.asset_tag}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Deactivate',
      rejectLabel: 'Cancel',
      accept: () => this.changeAssetStatus(asset, false)
    });
  }

  restoreAsset(asset: Asset): void {
    this.confirmationService.confirm({
      header: 'Restore Asset',
      message: `Are you sure you want to restore ${asset.asset_tag}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Restore',
      rejectLabel: 'Cancel',
      accept: () => this.changeAssetStatus(asset, true)
    });
  }

  clearFieldError(field: AssetField): void {
    this.formErrors.update((errors) => ({ ...errors, [field]: '' }));
  }

  private changeAssetStatus(asset: Asset, active: boolean): void {
    const request: Observable<unknown> = active
      ? this.assetService.restoreAsset(asset.id)
      : this.assetService.deactivateAsset(asset.id);
    request.subscribe({
      next: () => {
        this.loadAssets();
        this.messageService.add({
          severity: 'success',
          summary: active ? 'Asset restored' : 'Asset deactivated',
          detail: `${asset.asset_tag} was ${active ? 'restored' : 'deactivated'} successfully.`
        });
      },
      error: (error: HttpErrorResponse) => {
        this.showError(this.errorDetail(error, `Unable to ${active ? 'restore' : 'deactivate'} asset.`));
      }
    });
  }

  private clearFormErrors(): void {
    this.formErrors.set(this.emptyErrors());
  }

  private setFormErrors(error: HttpErrorResponse): void {
    const response = error.error as Record<string, unknown> | null;
    const fields: AssetField[] = [
      'name', 'category', 'brand', 'model', 'serial_number', 'purchase_date',
      'purchase_cost', 'vendor', 'invoice_number', 'warranty_start_date',
      'warranty_end_date', 'description', 'status', 'is_active'
    ];
    const errors = this.emptyErrors();
    for (const field of fields) errors[field] = this.fieldError(response?.[field]);
    this.formErrors.set(errors);
  }

  private emptyErrors(): Record<AssetField, string> {
    return {
      name: '', category: '', brand: '', model: '', serial_number: '',
      purchase_date: '', purchase_cost: '', vendor: '', invoice_number: '',
      warranty_start_date: '', warranty_end_date: '', description: '', status: '', is_active: ''
    };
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
