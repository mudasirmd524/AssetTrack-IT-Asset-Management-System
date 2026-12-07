import { Component } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Auth } from './auth';
import { authGuard, guestGuard } from './auth.guard';
import { authInterceptor } from './auth-interceptor';

@Component({ standalone: true, template: '' })
class GuardTestPage {}

function guardObservable(result: unknown): Observable<boolean | UrlTree> {
  return result as Observable<boolean | UrlTree>;
}

function tokenWithExpiry(exp: number): string {
  const payload = btoa(JSON.stringify({ exp }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `header.${payload}.signature`;
}

describe('authentication route guards', () => {
  let router: Router;
  let httpMock: HttpTestingController;
  const authUrl = `${environment.apiUrl}/auth`;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'protected', component: GuardTestPage, canActivate: [authGuard] },
          { path: 'login', component: GuardTestPage, canActivate: [guestGuard] },
          { path: 'dashboard', component: GuardTestPage }
        ]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting()
      ]
    });
    router = TestBed.inject(Router);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('redirects an unauthenticated user to login and preserves the requested URL', async () => {
    const result = await firstValueFrom(guardObservable(TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/protected?page=2' } as RouterStateSnapshot)
    )));

    expect(router.serializeUrl(result as ReturnType<Router['createUrlTree']>))
      .toBe('/login?returnUrl=%2Fprotected%3Fpage%3D2');
  });

  it('allows navigation when the access token has a future expiry', async () => {
    sessionStorage.setItem('access_token', tokenWithExpiry(Date.now() / 1000 + 60));

    const result = await firstValueFrom(guardObservable(TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/protected' } as RouterStateSnapshot)
    )));

    expect(result).toBe(true);
  });

  it('redirects expired access without a refresh token and preserves the URL', async () => {
    sessionStorage.setItem('access_token', tokenWithExpiry(Date.now() / 1000 - 60));

    const result = await firstValueFrom(guardObservable(TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/protected' } as RouterStateSnapshot)
    )));

    expect(router.serializeUrl(result as ReturnType<Router['createUrlTree']>))
      .toBe('/login?returnUrl=%2Fprotected');
    expect(httpMock.match(`${authUrl}/refresh/`)).toHaveLength(0);
  });

  it('allows direct navigation after refreshing expired access with a valid refresh token', async () => {
    sessionStorage.setItem('access_token', tokenWithExpiry(Date.now() / 1000 - 60));
    sessionStorage.setItem('refresh_token', 'valid-refresh');

    const navigation = router.navigateByUrl('/protected');
    await new Promise(resolve => setTimeout(resolve, 0));
    const refresh = httpMock.expectOne(`${authUrl}/refresh/`);
    expect(refresh.request.method).toBe('POST');
    refresh.flush({
      access: tokenWithExpiry(Date.now() / 1000 + 300),
      refresh: 'rotated-refresh'
    });
    await navigation;

    expect(router.url).toBe('/protected');
    expect(sessionStorage.getItem('refresh_token')).toBe('rotated-refresh');
  });

  it('redirects to login and clears tokens when refresh is invalid', async () => {
    sessionStorage.setItem('access_token', tokenWithExpiry(Date.now() / 1000 - 60));
    sessionStorage.setItem('refresh_token', 'invalid-refresh');

    const navigation = router.navigateByUrl('/protected?tab=history');
    await new Promise(resolve => setTimeout(resolve, 0));
    httpMock.expectOne(`${authUrl}/refresh/`).flush(
      { detail: 'Invalid refresh token' },
      { status: 401, statusText: 'Unauthorized' }
    );
    await navigation;

    expect(router.url).toBe('/login?returnUrl=%2Fprotected%3Ftab%3Dhistory');
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
  });

  it('redirects an authenticated user away from login', async () => {
    sessionStorage.setItem('access_token', tokenWithExpiry(Date.now() / 1000 + 60));

    const result = await firstValueFrom(guardObservable(TestBed.runInInjectionContext(() =>
      guestGuard({} as ActivatedRouteSnapshot, { url: '/login' } as RouterStateSnapshot)
    )));

    expect(router.serializeUrl(result as ReturnType<Router['createUrlTree']>)).toBe('/dashboard');
  });

  it('allows the public login route when no access token or refresh token exists', async () => {
    const result = await firstValueFrom(guardObservable(TestBed.runInInjectionContext(() =>
      guestGuard({} as ActivatedRouteSnapshot, { url: '/login' } as RouterStateSnapshot)
    )));
    expect(result).toBe(true);
  });
});
