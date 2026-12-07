import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { DesignationService } from './designation.service';

describe('DesignationService', () => {
  let service: DesignationService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/designations/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DesignationService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(DesignationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('uses status and search query parameters for the list request', () => {
    service.getDesignations('inactive', 'developer').subscribe();

    const request = httpMock.expectOne(
      (req) => req.url === apiUrl && req.params.get('status') === 'inactive'
        && req.params.get('search') === 'developer'
    );
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('deactivates through DELETE', () => {
    service.deactivateDesignation(12).subscribe();

    const request = httpMock.expectOne(`${apiUrl}12/`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ message: 'Designation deactivated successfully.' });
  });

  it('restores through PATCH with is_active true', () => {
    service.restoreDesignation(12).subscribe();

    const request = httpMock.expectOne(`${apiUrl}12/`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ is_active: true });
    request.flush({ id: 12, is_active: true });
  });
});
