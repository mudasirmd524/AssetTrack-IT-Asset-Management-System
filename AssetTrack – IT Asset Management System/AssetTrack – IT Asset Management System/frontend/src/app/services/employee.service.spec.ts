import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { EmployeeService } from './employee.service';

describe('EmployeeService', () => {
  let service: EmployeeService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/employees/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [EmployeeService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(EmployeeService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('sends status and search to the backend list endpoint', () => {
    service.getEmployees('inactive', 'engineer').subscribe();
    const request = httpMock.expectOne((req) => req.url === apiUrl
      && req.params.get('status') === 'inactive'
      && req.params.get('search') === 'engineer');
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('deactivates with DELETE and restores with PATCH', () => {
    service.deactivateEmployee(8).subscribe();
    const deleteRequest = httpMock.expectOne(`${apiUrl}8/`);
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush({ message: 'Employee deactivated successfully.' });

    service.restoreEmployee(8).subscribe();
    const restoreRequest = httpMock.expectOne(`${apiUrl}8/`);
    expect(restoreRequest.request.method).toBe('PATCH');
    expect(restoreRequest.request.body).toEqual({ is_active: true });
    restoreRequest.flush({ id: 8, is_active: true });
  });
});
