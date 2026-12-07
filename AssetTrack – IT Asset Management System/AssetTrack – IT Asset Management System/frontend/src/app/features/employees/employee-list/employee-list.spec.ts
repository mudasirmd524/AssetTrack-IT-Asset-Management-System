import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { Department } from '../../../models/department.model';
import { Designation } from '../../../models/designation.model';
import { Employee } from '../../../models/employee.model';
import { DepartmentService } from '../../../services/department.service';
import { DesignationService } from '../../../services/designation.service';
import { EmployeeService } from '../../../services/employee.service';
import { EmployeeList } from './employee-list';

describe('EmployeeList', () => {
  const department: Department = {
    id: 2, name: 'Engineering', code: 'ENG', is_active: true,
    created_at: '', updated_at: ''
  };
  const designation: Designation = {
    id: 5, department: department.id, department_name: department.name,
    name: 'Software Developer', code: 'SDE', is_active: true,
    created_at: '', updated_at: ''
  };
  const employee: Employee = {
    id: 10, employee_id: 'EMP010', first_name: 'Maya', last_name: 'Rao',
    email: 'maya@example.com', phone: '', is_active: true,
    department: department.id, department_name: department.name,
    designation: designation.id, designation_name: designation.name,
    joining_date: '2025-06-16', created_at: '', updated_at: ''
  };

  function createList(overrides: Record<string, unknown> = {}) {
    const employeeService = {
      getEmployees: vi.fn(() => of([employee])),
      createEmployee: vi.fn(() => of(employee)),
      updateEmployee: vi.fn(() => of(employee)),
      deactivateEmployee: vi.fn(() => of({ message: 'deactivated' })),
      restoreEmployee: vi.fn(() => of(employee)),
      ...overrides
    } as unknown as EmployeeService;
    const departmentService = {
      getDepartments: vi.fn(() => of([department]))
    } as unknown as DepartmentService;
    const designationService = {
      getActiveDesignationsForDepartment: vi.fn(() => of([designation]))
    } as unknown as DesignationService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    const confirmationService = { confirm: vi.fn() } as unknown as ConfirmationService;
    return {
      list: new EmployeeList(employeeService, departmentService, designationService,
        messageService, confirmationService),
      employeeService, departmentService, designationService, messageService, confirmationService
    };
  }

  it('loads active departments and the active employee list', () => {
    const { list, employeeService, departmentService } = createList();
    list.ngOnInit();
    expect(employeeService.getEmployees).toHaveBeenCalledWith('active', '');
    expect(departmentService.getDepartments).toHaveBeenCalledWith('active');
    expect(list.departments()).toEqual([department]);
  });

  it('uses each status filter and debounces backend search', () => {
    const { list, employeeService } = createList();
    list.ngOnInit();
    list.onStatusChange({ target: { value: 'inactive' } } as unknown as Event);
    list.onStatusChange({ target: { value: 'all' } } as unknown as Event);
    expect(employeeService.getEmployees).toHaveBeenNthCalledWith(1, 'active', '');
    expect(employeeService.getEmployees).toHaveBeenNthCalledWith(2, 'inactive', '');
    expect(employeeService.getEmployees).toHaveBeenNthCalledWith(3, 'all', '');

    vi.useFakeTimers();
    list.onSearchChange({ target: { value: 'maya' } } as unknown as Event);
    expect(employeeService.getEmployees).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(300);
    expect(employeeService.getEmployees).toHaveBeenLastCalledWith('all', 'maya');
    vi.useRealTimers();
    list.ngOnDestroy();
  });

  it('loads active designations for the selected department and refreshes them on change', () => {
    const { list, designationService } = createList();
    list.openEditDialog(employee);
    expect(designationService.getActiveDesignationsForDepartment)
      .toHaveBeenCalledWith(department.id);
    list.onDepartmentChanged(null);
    expect(list.designations()).toEqual([]);
  });

  it('keeps an invalid form open and maps duplicate and relationship field errors', () => {
    const failure = new HttpErrorResponse({ error: {
      employee_id: ['Employee ID already exists.'],
      email: ['Email already exists.'],
      designation: ['Selected designation does not belong to the selected department.']
    } });
    const { list, messageService } = createList({
      createEmployee: vi.fn(() => throwError(() => failure))
    });
    list.showDialog.set(true);
    list.saveEmployee(employee);
    expect(list.showDialog()).toBe(true);
    expect(list.formErrors()).toMatchObject({
      employee_id: 'Employee ID already exists.',
      email: 'Email already exists.',
      designation: 'Selected designation does not belong to the selected department.'
    });
    expect(messageService.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
  });

  it('uses create and update endpoints for add/edit', () => {
    const { list, employeeService } = createList();
    list.saveEmployee(employee);
    list.selectedEmployee.set(employee);
    list.saveEmployee(employee);
    expect(employeeService.createEmployee).toHaveBeenCalledWith(employee);
    expect(employeeService.updateEmployee).toHaveBeenCalledWith(employee.id, employee);
  });

  it('waits for confirmation before deactivating and restores through PATCH service', () => {
    const { list, employeeService, confirmationService } = createList();
    list.ngOnInit();
    list.deactivateEmployee(employee);
    expect(employeeService.deactivateEmployee).not.toHaveBeenCalled();
    vi.mocked(confirmationService.confirm).mock.calls[0][0].accept?.();
    expect(employeeService.deactivateEmployee).toHaveBeenCalledWith(employee.id);

    list.restoreEmployee({ ...employee, is_active: false });
    vi.mocked(confirmationService.confirm).mock.calls[1][0].accept?.();
    expect(employeeService.restoreEmployee).toHaveBeenCalledWith(employee.id);
  });
});
