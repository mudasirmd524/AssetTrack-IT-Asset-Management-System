import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  let service: ReportsService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/reports/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ReportsService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ReportsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('requests a report page with filters and backend pagination parameters', () => {
    service.getReport('allocation', { status: 'returned', search: 'EMP-03', asset_id: null }, 2, 10).subscribe();
    const request = httpMock.expectOne((req) => req.url === `${apiUrl}allocation/`
      && req.params.get('status') === 'returned'
      && req.params.get('search') === 'EMP-03'
      && req.params.get('page') === '2'
      && req.params.get('page_size') === '10'
      && !req.params.has('asset_id'));
    expect(request.request.method).toBe('GET');
    request.flush({ count: 0, next: null, previous: null, results: [] });
  });

  it('requests an Excel export with filters and no page parameters', () => {
    service.exportExcel('maintenance', { status: 'completed', cost_from: 20, search: 'screen' }).subscribe();
    const request = httpMock.expectOne((req) => req.url === `${apiUrl}maintenance/export/`
      && req.params.get('format') === 'xlsx'
      && req.params.get('status') === 'completed'
      && req.params.get('cost_from') === '20'
      && req.params.get('search') === 'screen'
      && !req.params.has('page'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['excel']));
  });
});
