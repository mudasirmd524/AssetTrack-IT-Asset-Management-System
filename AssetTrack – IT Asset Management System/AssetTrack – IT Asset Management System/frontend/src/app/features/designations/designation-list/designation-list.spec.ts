import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';

import { Department } from '../../../models/department.model';
import { Designation } from '../../../models/designation.model';
import { DepartmentService } from '../../../services/department.service';
import { DesignationService } from '../../../services/designation.service';
import { DesignationList } from './designation-list';

describe('DesignationList', () => {
  const department: Department = {
    id: 2,
    name: 'Engineering',
    code: 'ENG',
    is_active: true,
    created_at: '',
    updated_at: ''
  };
  const designation: Designation = {
    id: 5,
    department: department.id,
    department_name: department.name,
    name: 'Software Developer',
    code: 'SDE',
    is_active: true,
    created_at: '',
    updated_at: ''
  };

  function createList(overrides: Record<string, unknown> = {}) {
    const designationService = {
      getDesignations: vi.fn(() => of([designation])),
      createDesignation: vi.fn(() => of(designation)),
      updateDesignation: vi.fn(() => of(designation)),
      deactivateDesignation: vi.fn(() => of({ message: 'Designation deactivated successfully.' })),
      restoreDesignation: vi.fn(() => of({ message: 'Designation restored successfully.' })),
      ...overrides
    } as unknown as DesignationService;
    const departmentService = {
      getDepartments: vi.fn(() => of([department]))
    } as unknown as DepartmentService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    const confirmationService = { confirm: vi.fn() } as unknown as ConfirmationService;

    return {
      list: new DesignationList(
        designationService,
        departmentService,
        messageService,
        confirmationService
      ),
      designationService,
      departmentService,
      messageService,
      confirmationService
    };
  }

  it('loads active departments and the initial active designation list', () => {
    const { list, departmentService, designationService } = createList();

    list.ngOnInit();

    expect(departmentService.getDepartments).toHaveBeenCalledWith('active');
    expect(list.departments()).toEqual([department]);
    expect(designationService.getDesignations).toHaveBeenCalledWith('active', '');
  });

  it('maps Active, Inactive, and All to the list request', () => {
    const { list, designationService } = createList();

    list.ngOnInit();
    list.onStatusChange({ target: { value: 'inactive' } } as unknown as Event);
    list.onStatusChange({ target: { value: 'all' } } as unknown as Event);

    expect(designationService.getDesignations).toHaveBeenNthCalledWith(1, 'active', '');
    expect(designationService.getDesignations).toHaveBeenNthCalledWith(2, 'inactive', '');
    expect(designationService.getDesignations).toHaveBeenNthCalledWith(3, 'all', '');
  });

  it('debounces search and sends the term to the backend search request', () => {
    const { list, designationService } = createList();
    list.ngOnInit();
    vi.useFakeTimers();

    list.onSearchChange({ target: { value: 'engineer' } } as unknown as Event);
    expect(designationService.getDesignations).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(300);
    expect(designationService.getDesignations).toHaveBeenLastCalledWith('active', 'engineer');
    vi.useRealTimers();
  });

  it('sends create and edit payloads to the matching API methods', () => {
    const { list, designationService } = createList();
    const payload = { ...designation, name: 'Senior Developer', code: 'SRDEV' };

    list.saveDesignation(payload);
    list.selectedDesignation.set(designation);
    list.saveDesignation(payload);

    expect(designationService.createDesignation).toHaveBeenCalledWith(payload);
    expect(designationService.updateDesignation).toHaveBeenCalledWith(designation.id, payload);
  });

  it('maps duplicate field errors and keeps the form open after a save failure', () => {
    const failure = new HttpErrorResponse({
      error: {
        name: ['Duplicate designation name.'],
        code: ['Duplicate designation code.'],
        department: ['Selected department is inactive.']
      }
    });
    const { list, messageService } = createList({
      createDesignation: vi.fn(() => throwError(() => failure))
    });
    list.showDialog.set(true);

    list.saveDesignation(designation);

    expect(list.showDialog()).toBe(true);
    expect(list.formErrors()).toEqual({
      name: 'Duplicate designation name.',
      code: 'Duplicate designation code.',
      department: 'Selected department is inactive.',
      is_active: ''
    });
    expect(messageService.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
  });

  it('only deactivates after confirmation and uses DELETE', () => {
    const { list, designationService, confirmationService, messageService } = createList();
    list.ngOnInit();

    list.deactivateDesignation(designation);

    expect(designationService.deactivateDesignation).not.toHaveBeenCalled();
    const confirmation = vi.mocked(confirmationService.confirm).mock.calls[0][0];
    expect(confirmation.message).toBe('Are you sure you want to deactivate this designation?');
    confirmation.accept?.();

    expect(designationService.deactivateDesignation).toHaveBeenCalledWith(designation.id);
    expect(designationService.restoreDesignation).not.toHaveBeenCalled();
    expect(designationService.getDesignations).toHaveBeenCalledTimes(2);
    expect(messageService.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }));
  });

  it('restores only after confirmation and reports API failures without refreshing', () => {
    const failure = new HttpErrorResponse({ status: 500 });
    const { list, designationService, confirmationService, messageService } = createList({
      restoreDesignation: vi.fn(() => throwError(() => failure))
    });
    list.ngOnInit();
    list.restoreDesignation({ ...designation, is_active: false });

    const confirmation = vi.mocked(confirmationService.confirm).mock.calls[0][0];
    expect(confirmation.message).toBe('Are you sure you want to restore this designation?');
    confirmation.accept?.();

    expect(designationService.restoreDesignation).toHaveBeenCalledWith(designation.id);
    expect(designationService.deactivateDesignation).not.toHaveBeenCalled();
    expect(designationService.getDesignations).toHaveBeenCalledTimes(1);
    expect(messageService.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
  });
});
