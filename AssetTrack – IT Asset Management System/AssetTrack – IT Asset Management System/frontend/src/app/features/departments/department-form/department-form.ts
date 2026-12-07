import {
  Component,
  EventEmitter,
  Input,
  Output,
  OnChanges,
  SimpleChanges
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { CheckboxModule } from 'primeng/checkbox';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';

import { Department } from '../../../models/department.model';

@Component({
  selector: 'app-department-form',
  standalone: true,
  imports: [
    FormsModule,
    DialogModule,
    InputTextModule,
    CheckboxModule,
    ButtonModule,
    MessageModule
  ],
  templateUrl: './department-form.html',
  styleUrl: './department-form.scss'
})
export class DepartmentForm implements OnChanges {

  @Input() visible = false;
  @Input() department: Department | null = null;
  @Input() validationErrors: { name: string; code: string } = {
    name: '',
    code: ''
  };

  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() save = new EventEmitter<Department>();
  @Output() fieldEdited = new EventEmitter<'name' | 'code'>();

  name = '';
  code = '';
  is_active = true;

  ngOnChanges(changes: SimpleChanges): void {
    // validationErrors changes on every edit; only initialize field values
    // when a department is selected or the dialog is opened.
    if (
      !changes['department'] &&
      changes['visible']?.currentValue !== true
    ) {
      return;
    }

    if (this.department) {
      this.name = this.department.name;
      this.code = this.department.code;
      this.is_active = this.department.is_active;
    } else {
      this.resetForm();
    }
  }

  resetForm(): void {
    this.name = '';
    this.code = '';
    this.is_active = true;
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  saveDepartment(): void {
    const departmentData = {
      ...this.department,
      name: this.name,
      code: this.code,
      is_active: this.is_active
    } as Department;

    this.save.emit(departmentData);
  }
}
