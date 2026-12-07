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
import { Employee } from '../../../models/employee.model';

type EmployeeField =
  | 'employee_id'
  | 'first_name'
  | 'last_name'
  | 'email'
  | 'phone'
  | 'department'
  | 'designation'
  | 'joining_date'
  | 'is_active';

type EmployeeFieldErrors = Record<EmployeeField, string>;

@Component({
  selector: 'app-employee-form',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    SelectModule
  ],
  templateUrl: './employee-form.html',
  styleUrl: './employee-form.scss'
})
export class EmployeeForm implements OnChanges {
  @Input() visible = false;
  @Input() employee: Employee | null = null;
  @Input() departments: Department[] = [];
  @Input() designations: Designation[] = [];
  @Input() validationErrors: EmployeeFieldErrors = this.emptyErrors();

  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() save = new EventEmitter<Employee>();
  @Output() departmentChanged = new EventEmitter<number | null>();
  @Output() fieldEdited = new EventEmitter<EmployeeField>();

  employeeId = '';
  firstName = '';
  lastName = '';
  email = '';
  phone = '';
  departmentId: number | null = null;
  designationId: number | null = null;
  joiningDate = '';
  isActive = true;
  requiredErrors: EmployeeFieldErrors = this.emptyErrors();

  readonly statusOptions = [
    { label: 'Active', value: true },
    { label: 'Inactive', value: false }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['employee'] && changes['visible']?.currentValue !== true) {
      return;
    }

    this.requiredErrors = this.emptyErrors();
    if (this.employee) {
      this.employeeId = this.employee.employee_id;
      this.firstName = this.employee.first_name;
      this.lastName = this.employee.last_name;
      this.email = this.employee.email;
      this.phone = this.employee.phone ?? '';
      this.departmentId = this.employee.department;
      this.designationId = this.employee.designation;
      this.joiningDate = this.employee.joining_date;
      this.isActive = this.employee.is_active;
    } else {
      this.resetForm();
    }
  }

  onDepartmentChange(departmentId: number | null): void {
    this.departmentId = departmentId;
    this.designationId = null;
    this.departmentChanged.emit(departmentId);
    this.onFieldEdited('department');
    this.onFieldEdited('designation');
  }

  onFieldEdited(field: EmployeeField): void {
    this.requiredErrors[field] = '';
    this.fieldEdited.emit(field);
  }

  resetForm(): void {
    this.employeeId = '';
    this.firstName = '';
    this.lastName = '';
    this.email = '';
    this.phone = '';
    this.departmentId = null;
    this.designationId = null;
    this.joiningDate = '';
    this.isActive = true;
  }

  closeDialog(): void {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  saveEmployee(): void {
    const values = {
      employee_id: this.employeeId.trim(),
      first_name: this.firstName.trim(),
      last_name: this.lastName.trim(),
      email: this.email.trim(),
      phone: this.phone.trim(),
      department: this.departmentId,
      designation: this.designationId,
      joining_date: this.joiningDate,
      is_active: this.isActive
    };

    this.requiredErrors = {
      ...this.emptyErrors(),
      employee_id: values.employee_id ? '' : 'Employee ID is required.',
      first_name: values.first_name ? '' : 'First name is required.',
      last_name: values.last_name ? '' : 'Last name is required.',
      email: values.email ? '' : 'Email is required.',
      department: values.department ? '' : 'Department is required.',
      designation: values.designation ? '' : 'Designation is required.',
      joining_date: values.joining_date ? '' : 'Joining date is required.'
    };

    if (Object.values(this.requiredErrors).some(Boolean)) {
      return;
    }

    this.save.emit({
      ...this.employee,
      ...values,
      department: values.department as number,
      designation: values.designation as number
    } as Employee);
  }

  private emptyErrors(): EmployeeFieldErrors {
    return {
      employee_id: '',
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      department: '',
      designation: '',
      joining_date: '',
      is_active: ''
    };
  }
}
