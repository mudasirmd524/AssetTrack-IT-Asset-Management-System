import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { AssetCategoryService } from './asset-category.service';

describe('AssetCategoryService', () => {
  let service: AssetCategoryService;
  let httpMock: HttpTestingController;
  const apiUrl = `${environment.apiUrl}/asset-categories/`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AssetCategoryService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AssetCategoryService);
    httpMock = TestBed.inject(HttpTestingController);
  });
  afterEach(() => httpMock.verify());

  it('sends status and search query parameters', () => {
    service.getCategories('inactive', 'computer').subscribe();
    const request = httpMock.expectOne((req) => req.url === apiUrl
      && req.params.get('status') === 'inactive'
      && req.params.get('search') === 'computer');
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('uses DELETE to deactivate and PATCH to restore', () => {
    service.deactivateCategory(2).subscribe();
    const deactivate = httpMock.expectOne(`${apiUrl}2/`);
    expect(deactivate.request.method).toBe('DELETE');
    deactivate.flush({ message: 'deactivated' });
    service.restoreCategory(2).subscribe();
    const restore = httpMock.expectOne(`${apiUrl}2/`);
    expect(restore.request.method).toBe('PATCH');
    expect(restore.request.body).toEqual({ is_active: true });
    restore.flush({ id: 2, is_active: true });
  });
});
