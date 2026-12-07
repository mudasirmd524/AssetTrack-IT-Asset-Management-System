import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';

import { Department } from '../../../models/department.model';
import { Designation } from '../../../models/designation.model';

@Component({
  selector: 'app-designation-form',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    SelectModule
  ],
  templateUrl: './designation-form.html',
  styleUrl: './designation-form.scss'
})
export class DesignationForm implements OnChanges {
  @Input() visible = false;
  @Input() designation: Designation | null = null;
  @Input() departments: Department[] = [];
  @Input() validationErrors: {
    name: string;
    code: string;
    department: string;
    is_active: string;
  } = {
    name: '',
    code: '',
    department: '',
    is_active: ''
  };

  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() save = new EventEmitter<Designation>();
  @Output() fieldEdited = new EventEmitter<'name' | 'code' | 'department' | 'is_active'>();

  name = '';
  code = '';
  departmentId: number | null = null;
  isActive = true;
  readonly statusOptions = [
    { label: 'Active', value: true },
    { label: 'Inactive', value: false }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['designation'] && changes['visible']?.currentValue !== true) {
      return;
    }

    if (this.designation) {
      this.name = this.designation.name;
      this.code = this.designation.code;
      this.departmentId = this.designation.department;
      this.isActive = this.designation.is_active;
    } else {
      this.resetForm();
    }
  }

  resetForm(): void {
    this.name = '';
    this.code = '';
    this.departmentId = null;
    this.isActive = true;
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  saveDesignation(): void {
    this.save.emit({
      ...this.designation,
      name: this.name,
      code: this.code,
      department: this.departmentId as number,
      is_active: this.isActive
    } as Designation);
  }
}
