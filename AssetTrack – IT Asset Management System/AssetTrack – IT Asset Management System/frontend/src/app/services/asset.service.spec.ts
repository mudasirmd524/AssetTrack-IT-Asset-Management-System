import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { AssetService } from './asset.service';

describe('AssetService', () => {
  let service: AssetService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/assets/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AssetService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AssetService);
    httpMock = TestBed.inject(HttpTestingController);
  });
  afterEach(() => httpMock.verify());

  it('sends record status, search and category without a second status parameter', () => {
    service.getAssets('all', 'thinkpad', 6).subscribe();
    const request = httpMock.expectOne((req) => req.url === apiUrl
      && req.params.get('status') === 'all'
      && req.params.get('search') === 'thinkpad'
      && req.params.get('category') === '6');
    expect(request.request.params.getAll('status')).toEqual(['all']);
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('uses DELETE to deactivate and PATCH to restore', () => {
    service.deactivateAsset(7).subscribe();
    const deactivate = httpMock.expectOne(`${apiUrl}7/`);
    expect(deactivate.request.method).toBe('DELETE');
    deactivate.flush({ message: 'deactivated' });
    service.restoreAsset(7).subscribe();
    const restore = httpMock.expectOne(`${apiUrl}7/`);
    expect(restore.request.method).toBe('PATCH');
    expect(restore.request.body).toEqual({ is_active: true });
    restore.flush({ id: 7, is_active: true });
  });
});
