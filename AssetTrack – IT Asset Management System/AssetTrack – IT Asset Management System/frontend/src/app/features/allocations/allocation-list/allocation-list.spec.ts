import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AssetAllocation } from '../../../models/asset-allocation.model';
import { Employee } from '../../../models/employee.model';
import { AssetAllocationService } from '../../../services/asset-allocation.service';
import { AssetService } from '../../../services/asset.service';
import { EmployeeService } from '../../../services/employee.service';
import { AllocationList } from './allocation-list';

describe('AllocationList', () => {
  const allocation: AssetAllocation = {
    id: 10, asset: 3, asset_tag: 'AST-0003', asset_name: 'Office Laptop',
    employee: 5, employee_id: 'EMP005', employee_name: 'Maya Rao',
    assigned_date: '2026-02-01', expected_return_date: '2026-03-01',
    returned_date: null, status: 'allocated', notes: '', created_at: '', updated_at: ''
  };
  const employee: Employee = {
    id: 5, employee_id: 'EMP005', first_name: 'Maya', last_name: 'Rao',
    email: 'maya@example.com', phone: '', is_active: true, department: 2,
    department_name: 'Engineering', designation: 3, designation_name: 'Engineer',
    joining_date: '2024-01-01', created_at: '', updated_at: ''
  };

  function createList() {
    const allocationService = {
      getAllocations: vi.fn(() => of([allocation]))
    } as unknown as AssetAllocationService;
    const employeeService = {
      getEmployees: vi.fn(() => of([employee]))
    } as unknown as EmployeeService;
    const messageService = { add: vi.fn() } as unknown as MessageService;
    return {
      list: new AllocationList(allocationService, employeeService, messageService),
      allocationService, employeeService, messageService
    };
  }

  it('loads allocation rows and employee filter choices', () => {
    const { list, allocationService, employeeService } = createList();
    list.ngOnInit();
    expect(allocationService.getAllocations).toHaveBeenCalledWith('', '', null);
    expect(employeeService.getEmployees).toHaveBeenCalledWith('all');
    expect(list.allocations()).toEqual([allocation]);
    expect(list.employeeLabel(employee)).toBe('EMP005 — Maya Rao');
    list.ngOnDestroy();
  });

  it('renders allocation rows and all three modal components', async () => {
    const getAssetHistory = vi.fn(() => of([allocation]));
    const returnedAllocation = { ...allocation, id: 11, status: 'returned' as const, returned_date: '2026-03-01' };
    TestBed.configureTestingModule({
      imports: [AllocationList],
      providers: [
        { provide: AssetAllocationService, useValue: { getAllocations: () => of([allocation, returnedAllocation]), getAllocation: () => of(allocation), getAssetHistory } },
        { provide: EmployeeService, useValue: { getEmployees: () => of([employee]) } },
        { provide: AssetService, useValue: { getAssets: () => of([]) } }
      ]
    });
    const fixture = TestBed.createComponent(AllocationList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Asset Allocations');
    expect(text).toContain('AST-0003');
    expect(text).toContain('Maya Rao');
    expect(text).toContain('Allocated');
    expect(text).toContain('Return');
    expect(fixture.nativeElement.querySelector('app-assignment-form p-dialog')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-return-form p-dialog')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-allocation-history-dialog p-dialog')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('button.history-button').length).toBe(2);
    const returnButtons = fixture.nativeElement.querySelectorAll('button.return-button') as NodeListOf<HTMLButtonElement>;
    expect(returnButtons.length).toBe(2);
    expect(returnButtons[0].disabled).toBe(false);
    expect(returnButtons[1].disabled).toBe(true);
    const returnAction = vi.spyOn(fixture.componentInstance, 'returnAllocation');
    returnButtons[1].click();
    expect(returnAction).not.toHaveBeenCalled();
    expect(fixture.componentInstance.returnDialogVisible()).toBe(false);
    const historyButton = fixture.nativeElement.querySelector('button.history-button') as HTMLButtonElement;
    historyButton.click();
    fixture.detectChanges();
    expect(getAssetHistory).toHaveBeenCalledWith(allocation.asset);
    expect(fixture.componentInstance.historyDialogVisible()).toBe(true);
  });

  it('sends search, status and employee changes to backend filters', () => {
    const { list, allocationService } = createList();
    list.ngOnInit();
    vi.useFakeTimers();
    list.onSearchChange({ target: { value: 'AST-0003' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    expect(allocationService.getAllocations).toHaveBeenLastCalledWith('AST-0003', '', null);
    vi.useRealTimers();
    list.onStatusChange({ target: { value: 'returned' } } as unknown as Event);
    list.onEmployeeChange({ target: { value: '5' } } as unknown as Event);
    expect(allocationService.getAllocations).toHaveBeenLastCalledWith('AST-0003', 'returned', 5);
    list.ngOnDestroy();
  });

  it('opens the Return dialog for the selected allocation', () => {
    const { list } = createList();
    list.returnAllocation(allocation);
    expect(list.selectedAllocation()).toEqual(allocation);
    expect(list.returnDialogVisible()).toBe(true);
  });

  it('opens the Assign Asset dialog from the list action', () => {
    const { list } = createList();
    list.assignAsset();
    expect(list.assignmentDialogVisible()).toBe(true);
  });
});
