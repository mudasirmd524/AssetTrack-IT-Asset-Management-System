import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { MaintenanceService } from './maintenance.service';

describe('MaintenanceService', () => {
  let service: MaintenanceService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/maintenance/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MaintenanceService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(MaintenanceService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('uses search, status, and asset query parameters', () => {
    service.getMaintenance(' fan ', 'in_progress', 12).subscribe();
    const filtered = httpMock.expectOne((request) => request.url === apiUrl
      && request.params.get('search') === 'fan'
      && request.params.get('status') === 'in_progress'
      && request.params.get('asset') === '12');
    expect(filtered.request.method).toBe('GET');
    filtered.flush([]);
  });

  it('omits status for All and supports asset-only history queries', () => {
    service.getMaintenance('', 'all', 12).subscribe();
    const allForAsset = httpMock.expectOne((request) => request.url === apiUrl
      && request.params.get('asset') === '12');
    expect(allForAsset.request.params.has('status')).toBe(false);
    allForAsset.flush([]);
  });

  it('uses the maintenance detail, create, and PATCH update endpoints', () => {
    service.getMaintenanceById(8).subscribe();
    const detail = httpMock.expectOne(`${apiUrl}8/`);
    expect(detail.request.method).toBe('GET');
    detail.flush({ id: 8 });

    const createPayload = { asset: 12, issue_title: 'Fan repair', reported_date: '2026-12-01' };
    service.createMaintenance(createPayload).subscribe();
    const create = httpMock.expectOne(apiUrl);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(createPayload);
    create.flush({ id: 9 });

    const updatePayload = { status: 'in_progress' as const };
    service.updateMaintenance(9, updatePayload).subscribe();
    const update = httpMock.expectOne(`${apiUrl}9/`);
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual(updatePayload);
    update.flush({ id: 9, status: 'in_progress' });
  });
});
