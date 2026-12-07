import { EmployeeForm } from './employee-form';

describe('EmployeeForm', () => {
  it('emits the employee fields and selected foreign-key IDs', () => {
    const form = new EmployeeForm();
    form.employeeId = ' EMP020 ';
    form.firstName = ' Rina ';
    form.lastName = ' Shah ';
    form.email = ' rina@example.com ';
    form.phone = ' 5550100 ';
    form.departmentId = 3;
    form.designationId = 7;
    form.joiningDate = '2026-02-14';
    let submitted: unknown;
    form.save.subscribe((value) => submitted = value);

    form.saveEmployee();

    expect(submitted).toEqual({
      employee_id: 'EMP020', first_name: 'Rina', last_name: 'Shah',
      email: 'rina@example.com', phone: '5550100', department: 3,
      designation: 7, joining_date: '2026-02-14', is_active: true
    });
  });

  it('clears designation selection when department changes', () => {
    const form = new EmployeeForm();
    form.departmentId = 3;
    form.designationId = 7;
    let selectedDepartment: number | null | undefined;
    form.departmentChanged.subscribe((value) => selectedDepartment = value);

    form.onDepartmentChange(4);

    expect(selectedDepartment).toBe(4);
    expect(form.departmentId).toBe(4);
    expect(form.designationId).toBeNull();
  });

  it('blocks submission when required fields are missing', () => {
    const form = new EmployeeForm();
    const save = vi.fn();
    form.save.subscribe(save);

    form.saveEmployee();

    expect(save).not.toHaveBeenCalled();
    expect(form.requiredErrors.employee_id).toBe('Employee ID is required.');
    expect(form.requiredErrors.department).toBe('Department is required.');
  });
});
