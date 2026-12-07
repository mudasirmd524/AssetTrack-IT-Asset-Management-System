import {
  Component, EventEmitter, Input, OnChanges, Output, SimpleChanges
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { AssetCategory } from '../../../models/asset-category.model';

type CategoryField = 'name' | 'code' | 'description' | 'is_active';
type CategoryErrors = Record<CategoryField, string>;

@Component({
  selector: 'app-asset-category-form',
  standalone: true,
  imports: [FormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, SelectModule, TextareaModule],
  templateUrl: './asset-category-form.html',
  styleUrl: './asset-category-form.scss'
})
export class AssetCategoryForm implements OnChanges {
  @Input() visible = false;
  @Input() category: AssetCategory | null = null;
  @Input() validationErrors: CategoryErrors = this.emptyErrors();
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() save = new EventEmitter<Partial<AssetCategory>>();
  @Output() fieldEdited = new EventEmitter<CategoryField>();

  name = '';
  code = '';
  description = '';
  isActive = true;
  requiredErrors: CategoryErrors = this.emptyErrors();
  readonly statusOptions = [
    { label: 'Active', value: true },
    { label: 'Inactive', value: false }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['category'] && changes['visible']?.currentValue !== true) return;
    this.requiredErrors = this.emptyErrors();
    if (this.category) {
      this.name = this.category.name;
      this.code = this.category.code;
      this.description = this.category.description ?? '';
      this.isActive = this.category.is_active;
    } else {
      this.name = '';
      this.code = '';
      this.description = '';
      this.isActive = true;
    }
  }

  onFieldEdited(field: CategoryField): void {
    this.requiredErrors[field] = '';
    this.fieldEdited.emit(field);
  }

  saveCategory(): void {
    const name = this.name.trim();
    const code = this.code.trim();
    this.requiredErrors = {
      ...this.emptyErrors(),
      name: name ? '' : 'Category name is required.',
      code: code ? '' : 'Category code is required.'
    };
    if (this.requiredErrors.name || this.requiredErrors.code) return;
    this.save.emit({
      name,
      code,
      description: this.description.trim(),
      is_active: this.isActive
    });
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  private emptyErrors(): CategoryErrors {
    return { name: '', code: '', description: '', is_active: '' };
  }
}
