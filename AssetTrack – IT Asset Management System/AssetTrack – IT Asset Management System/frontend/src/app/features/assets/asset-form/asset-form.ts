import {
  Component, EventEmitter, Input, OnChanges, Output, SimpleChanges
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { Asset, AssetLifecycleStatus } from '../../../models/asset.model';
import { AssetCategory } from '../../../models/asset-category.model';

type AssetField =
  | 'name' | 'category' | 'brand' | 'model' | 'serial_number' | 'purchase_date'
  | 'purchase_cost' | 'vendor' | 'invoice_number' | 'warranty_start_date'
  | 'warranty_end_date' | 'description' | 'status' | 'is_active';
type AssetErrors = Record<AssetField, string>;

@Component({
  selector: 'app-asset-form',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, TextareaModule],
  templateUrl: './asset-form.html',
  styleUrl: './asset-form.scss'
})
export class AssetForm implements OnChanges {
  @Input() visible = false;
  @Input() asset: Asset | null = null;
  @Input() categories: AssetCategory[] = [];
  @Input() validationErrors: AssetErrors = this.emptyErrors();
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() save = new EventEmitter<Partial<Asset>>();
  @Output() fieldEdited = new EventEmitter<AssetField>();

  name = '';
  categoryId: number | null = null;
  brand = '';
  model = '';
  serialNumber = '';
  purchaseDate = '';
  purchaseCost: number | null = null;
  vendor = '';
  invoiceNumber = '';
  warrantyStartDate = '';
  warrantyEndDate = '';
  description = '';
  lifecycleStatus: AssetLifecycleStatus = 'available';
  requiredErrors: AssetErrors = this.emptyErrors();

  readonly statusOptions = [
    { label: 'Available', value: 'available' },
    { label: 'Under Maintenance', value: 'under_maintenance' },
    { label: 'Retired', value: 'retired' },
    { label: 'Lost', value: 'lost' }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['asset'] && changes['visible']?.currentValue !== true) return;
    this.requiredErrors = this.emptyErrors();
    if (this.asset) {
      this.name = this.asset.name;
      this.categoryId = this.asset.category;
      this.brand = this.asset.brand ?? '';
      this.model = this.asset.model ?? '';
      this.serialNumber = this.asset.serial_number ?? '';
      this.purchaseDate = this.asset.purchase_date ?? '';
      this.purchaseCost = this.asset.purchase_cost == null ? null : Number(this.asset.purchase_cost);
      this.vendor = this.asset.vendor ?? '';
      this.invoiceNumber = this.asset.invoice_number ?? '';
      this.warrantyStartDate = this.asset.warranty_start_date ?? '';
      this.warrantyEndDate = this.asset.warranty_end_date ?? '';
      this.description = this.asset.description ?? '';
      this.lifecycleStatus = this.asset.status;
    } else {
      this.resetForm();
    }
  }

  onFieldEdited(field: AssetField): void {
    this.requiredErrors[field] = '';
    this.fieldEdited.emit(field);
  }

  saveAsset(): void {
    const name = this.name.trim();
    this.requiredErrors = {
      ...this.emptyErrors(),
      name: name ? '' : 'Asset name is required.',
      category: this.categoryId == null ? 'Category is required.' : ''
    };
    if (this.requiredErrors.name || this.requiredErrors.category) return;

    this.save.emit({
      name,
      category: this.categoryId as number,
      brand: this.brand.trim(),
      model: this.model.trim(),
      serial_number: this.serialNumber.trim() || null,
      purchase_date: this.purchaseDate || null,
      purchase_cost: this.purchaseCost,
      vendor: this.vendor.trim(),
      invoice_number: this.invoiceNumber.trim(),
      warranty_start_date: this.warrantyStartDate || null,
      warranty_end_date: this.warrantyEndDate || null,
      description: this.description.trim(),
      status: this.lifecycleStatus,
      is_active: this.asset?.is_active ?? true
    });
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  private resetForm(): void {
    this.name = '';
    this.categoryId = null;
    this.brand = '';
    this.model = '';
    this.serialNumber = '';
    this.purchaseDate = '';
    this.purchaseCost = null;
    this.vendor = '';
    this.invoiceNumber = '';
    this.warrantyStartDate = '';
    this.warrantyEndDate = '';
    this.description = '';
    this.lifecycleStatus = 'available';
  }

  private emptyErrors(): AssetErrors {
    return {
      name: '', category: '', brand: '', model: '', serial_number: '',
      purchase_date: '', purchase_cost: '', vendor: '', invoice_number: '',
      warranty_start_date: '', warranty_end_date: '', description: '', status: '', is_active: ''
    };
  }
}
