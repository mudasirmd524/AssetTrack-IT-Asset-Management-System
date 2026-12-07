import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { environment } from '../../environments/environment';
import { Auth } from './auth';
import { authInterceptor } from './auth-interceptor';

describe('authInterceptor token refresh', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let router: { url: string; navigate: ReturnType<typeof vi.fn> };
  const apiUrl = environment.apiUrl;

  beforeEach(() => {
    sessionStorage.clear();
    router = { url: '/assets', navigate: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: router }
      ]
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  function setTokens(): void {
    sessionStorage.setItem('access_token', 'expired-access');
    sessionStorage.setItem('refresh_token', 'current-refresh');
  }

  it('refreshes after 401, stores rotated tokens, and retries with the new access token', () => {
    setTokens();
    let response: unknown;
    http.get(`${apiUrl}/assets/`).subscribe(value => response = value);

    const original = httpMock.expectOne(`${apiUrl}/assets/`);
    expect(original.request.headers.get('Authorization')).toBe('Bearer expired-access');
    original.flush({}, { status: 401, statusText: 'Unauthorized' });

    const refresh = httpMock.expectOne(`${apiUrl}/auth/refresh/`);
    expect(refresh.request.method).toBe('POST');
    expect(refresh.request.body).toEqual({ refresh: 'current-refresh' });
    refresh.flush({ access: 'new-access', refresh: 'rotated-refresh' });

    const retry = httpMock.expectOne(`${apiUrl}/assets/`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-access');
    retry.flush({ ok: true });

    expect(response).toEqual({ ok: true });
    expect(sessionStorage.getItem('access_token')).toBe('new-access');
    expect(sessionStorage.getItem('refresh_token')).toBe('rotated-refresh');
  });

  it('shares one refresh request across simultaneous 401 responses', () => {
    setTokens();
    const responses: unknown[] = [];
    http.get(`${apiUrl}/assets/1/`).subscribe(value => responses.push(value));
    http.get(`${apiUrl}/assets/2/`).subscribe(value => responses.push(value));

    httpMock.expectOne(`${apiUrl}/assets/1/`).flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne(`${apiUrl}/assets/2/`).flush({}, { status: 401, statusText: 'Unauthorized' });

    const refreshRequests = httpMock.match(`${apiUrl}/auth/refresh/`);
    expect(refreshRequests).toHaveLength(1);
    refreshRequests[0].flush({ access: 'shared-access', refresh: 'shared-refresh' });

    httpMock.expectOne(`${apiUrl}/assets/1/`).flush({ id: 1 });
    httpMock.expectOne(`${apiUrl}/assets/2/`).flush({ id: 2 });
    expect(responses).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('clears both tokens and redirects to login when refresh fails', () => {
    setTokens();
    let failure: unknown;
    http.get(`${apiUrl}/assets/`).subscribe({ error: error => failure = error });
    httpMock.expectOne(`${apiUrl}/assets/`).flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne(`${apiUrl}/auth/refresh/`).flush(
      { detail: 'Invalid refresh token' },
      { status: 401, statusText: 'Unauthorized' }
    );

    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/assets' }
    });
  });

  it('clears tokens and redirects when no refresh token exists', () => {
    sessionStorage.setItem('access_token', 'expired-access');
    http.get(`${apiUrl}/assets/`).subscribe({ error: () => undefined });
    httpMock.expectOne(`${apiUrl}/assets/`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(httpMock.match(`${apiUrl}/auth/refresh/`)).toHaveLength(0);
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/assets' }
    });
  });

  it('does not run refresh logic for login or refresh endpoint failures', () => {
    http.post(`${apiUrl}/auth/login/`, {}).subscribe({ error: () => undefined });
    httpMock.expectOne(`${apiUrl}/auth/login/`).flush(
      {}, { status: 401, statusText: 'Unauthorized' }
    );

    http.post(`${apiUrl}/auth/refresh/`, {}).subscribe({ error: () => undefined });
    httpMock.expectOne(`${apiUrl}/auth/refresh/`).flush(
      {}, { status: 401, statusText: 'Unauthorized' }
    );

    expect(httpMock.match(`${apiUrl}/auth/refresh/`)).toHaveLength(0);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('does not retry the original request more than once', () => {
    setTokens();
    let failure: unknown;
    http.get(`${apiUrl}/assets/`).subscribe({ error: error => failure = error });
    httpMock.expectOne(`${apiUrl}/assets/`).flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne(`${apiUrl}/auth/refresh/`).flush({ access: 'new-access' });
    httpMock.expectOne(`${apiUrl}/assets/`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect(httpMock.match(`${apiUrl}/assets/`)).toHaveLength(0);
    expect(httpMock.match(`${apiUrl}/auth/refresh/`)).toHaveLength(0);
  });
});
