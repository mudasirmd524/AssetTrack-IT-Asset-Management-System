import { SimpleChange } from '@angular/core';
import { of } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { Department } from '../../../models/department.model';
import { DepartmentService } from '../../../services/department.service';
import { DepartmentForm } from './department-form';
import { DepartmentList } from '../department-list/department-list';

describe('Department Add/Edit submission', () => {
  const existingDepartment: Department = {
    id: 7,
    name: 'Software Developer',
    code: 'SDE',
    is_active: true,
    created_at: '',
    updated_at: ''
  };

  it('preserves and emits values for a new department after validation changes', () => {
    const form = new DepartmentForm();
    form.ngOnChanges({
      visible: new SimpleChange(false, true, false)
    });

    form.name = 'Software Developer';
    form.code = 'SDE';
    form.validationErrors = { name: 'Name error', code: 'Code error' };
    form.ngOnChanges({
      validationErrors: new SimpleChange(
        { name: '', code: '' },
        form.validationErrors,
        false
      )
    });

    let emitted: Department | undefined;
    form.save.subscribe((value) => emitted = value);
    form.saveDepartment();

    expect(emitted).toMatchObject({
      name: 'Software Developer',
      code: 'SDE',
      is_active: true
    });
  });

  it('preserves edited values and passes them to the update API', () => {
    const form = new DepartmentForm();
    form.department = existingDepartment;
    form.ngOnChanges({
      department: new SimpleChange(null, existingDepartment, true)
    });

    form.name = 'Software Developer II';
    form.code = 'SDE2';
    form.validationErrors = { name: 'Name error', code: '' };
    form.ngOnChanges({
      validationErrors: new SimpleChange(
        { name: '', code: '' },
        form.validationErrors,
        false
      )
    });

    let emitted: Department | undefined;
    form.save.subscribe((value) => emitted = value);
    form.saveDepartment();

    const departmentService = {
      getDepartments: vi.fn(() => of([])),
      updateDepartment: vi.fn(() => of(existingDepartment)),
      createDepartment: vi.fn(() => of(existingDepartment))
    } as unknown as DepartmentService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    const confirmationService = { confirm: vi.fn() } as unknown as ConfirmationService;
    const departmentList = new DepartmentList(
      departmentService,
      messageService,
      confirmationService
    );
    departmentList.selectedDepartment = existingDepartment;
    departmentList.saveDepartment(emitted!);

    expect(departmentService.updateDepartment).toHaveBeenCalledWith(
      existingDepartment.id,
      expect.objectContaining({
        name: 'Software Developer II',
        code: 'SDE2',
        is_active: true
      })
    );
    expect(departmentService.createDepartment).not.toHaveBeenCalled();
  });

  it('passes new department values to the create API', () => {
    const departmentService = {
      getDepartments: vi.fn(() => of([])),
      createDepartment: vi.fn(() => of(existingDepartment)),
      updateDepartment: vi.fn(() => of(existingDepartment))
    } as unknown as DepartmentService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    const confirmationService = { confirm: vi.fn() } as unknown as ConfirmationService;
    const departmentList = new DepartmentList(
      departmentService,
      messageService,
      confirmationService
    );

    departmentList.saveDepartment({
      name: 'Software Developer',
      code: 'SDE',
      is_active: true
    } as Department);

    expect(departmentService.createDepartment).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Software Developer',
        code: 'SDE',
        is_active: true
      })
    );
    expect(departmentService.updateDepartment).not.toHaveBeenCalled();
  });
});
