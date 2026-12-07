import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/dashboard/overview/`;
  const organizationUrl = `${environment.apiUrl}/dashboard/organization/`;
  const distributionUrl = `${environment.apiUrl}/dashboard/asset-distribution/`;
  const recentAssetsUrl = `${environment.apiUrl}/dashboard/recent-assets/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DashboardService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(DashboardService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('requests the Dashboard overview API once and returns its response', () => {
    const response = {
      total_assets: 12,
      available_assets: 5,
      assigned_assets: 4,
      under_maintenance_assets: 3
    };
    let result: typeof response | undefined;
    service.getOverview().subscribe((data) => result = data);
    const request = httpMock.expectOne(apiUrl);
    expect(request.request.method).toBe('GET');
    request.flush(response);
    expect(result).toEqual(response);
  });

  it('requests the organization summary endpoint and returns its response', () => {
    const response = { total_employees: 7, total_departments: 3 };
    let result: typeof response | undefined;
    service.getOrganizationSummary().subscribe((data) => result = data);
    const request = httpMock.expectOne(organizationUrl);
    expect(request.request.method).toBe('GET');
    request.flush(response);
    expect(result).toEqual(response);
  });

  it('requests the asset distribution endpoint and returns its response', () => {
    const response = {
      total_assets: 2,
      distribution: [{ status: 'available', count: 2, percentage: 100 }]
    };
    let result: typeof response | undefined;
    service.getAssetDistribution().subscribe((data) => result = data);
    const request = httpMock.expectOne(distributionUrl);
    expect(request.request.method).toBe('GET');
    request.flush(response);
    expect(result).toEqual(response);
  });

  it('requests the requested recent assets page with the page size', () => {
    service.getRecentAssets(2, 10).subscribe();
    const request = httpMock.expectOne((req) => req.url === recentAssetsUrl
      && req.params.get('page') === '2'
      && req.params.get('page_size') === '10');
    expect(request.request.method).toBe('GET');
    request.flush({ count: 0, next: null, previous: null, results: [] });
  });
});
