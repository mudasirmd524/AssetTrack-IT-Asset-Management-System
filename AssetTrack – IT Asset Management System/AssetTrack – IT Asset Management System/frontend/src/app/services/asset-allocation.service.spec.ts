import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { AssetAllocationService } from './asset-allocation.service';

describe('AssetAllocationService', () => {
  let service: AssetAllocationService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/allocations/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AssetAllocationService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AssetAllocationService);
    httpMock = TestBed.inject(HttpTestingController);
  });
  afterEach(() => httpMock.verify());

  it('uses backend search, status and employee filters and omits empty filters', () => {
    service.getAllocations('AST-20', 'returned', 5).subscribe();
    const filtered = httpMock.expectOne((req) => req.url === apiUrl
      && req.params.get('search') === 'AST-20'
      && req.params.get('status') === 'returned'
      && req.params.get('employee') === '5');
    expect(filtered.request.method).toBe('GET');
    filtered.flush([]);

    service.getAllocations('', '', null).subscribe();
    const all = httpMock.expectOne(apiUrl);
    expect(all.request.params.keys()).toEqual([]);
    all.flush([]);
  });

  it('fetches asset allocation history using the asset ID filter', () => {
    service.getAssetHistory(7).subscribe();
    const request = httpMock.expectOne((req) => req.url === apiUrl && req.params.get('asset') === '7');
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('uses POST for allocation and dedicated POST return action', () => {
    const createPayload = {
      asset: 3, employee: 5, assigned_date: '2026-02-01',
      expected_return_date: null, notes: ''
    };
    service.createAllocation(createPayload).subscribe();
    const create = httpMock.expectOne(apiUrl);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(createPayload);
    create.flush({ id: 10 });

    service.returnAllocation(10, { returned_date: '2026-02-10', notes: 'Checked' }).subscribe();
    const returned = httpMock.expectOne(`${apiUrl}10/return/`);
    expect(returned.request.method).toBe('POST');
    expect(returned.request.body).toEqual({ returned_date: '2026-02-10', notes: 'Checked' });
    returned.flush({ id: 10, status: 'returned' });
  });
});
