import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { environment } from '../../environments/environment';
import { Auth, CurrentUser } from './auth';
import { authInterceptor } from './auth-interceptor';

function accessTokenWithExpiry(exp: number): string {
  const payload = btoa(JSON.stringify({ exp }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `header.${payload}.signature`;
}

describe('Auth user and logout flow', () => {
  let auth: Auth;
  let httpMock: HttpTestingController;
  let router: { url: string; navigate: ReturnType<typeof vi.fn> };
  const authUrl = `${environment.apiUrl}/auth`;
  const currentUser: CurrentUser = {
    id: 4,
    first_name: 'Mudasir',
    last_name: 'Khan',
    full_name: 'Mudasir Khan',
    username: 'mudasir@example.com',
    email: 'mudasir@example.com'
  };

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
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  function storeTokens(): void {
    sessionStorage.setItem('access_token', 'access-secret');
    sessionStorage.setItem('refresh_token', 'refresh-secret');
  }

  it('loads the current user after successful login and stores only the tokens', () => {
    let result: CurrentUser | undefined;
    auth.login('mudasir@example.com', 'password').subscribe(user => result = user);

    const login = httpMock.expectOne(`${authUrl}/login/`);
    expect(login.request.body).toEqual({ email: 'mudasir@example.com', password: 'password' });
    login.flush({ access: 'access-token', refresh: 'refresh-token' });

    const profile = httpMock.expectOne(`${authUrl}/me/`);
    expect(profile.request.method).toBe('GET');
    expect(profile.request.headers.get('Authorization')).toBe('Bearer access-token');
    profile.flush(currentUser);

    expect(result).toEqual(currentUser);
    expect(sessionStorage.getItem('access_token')).toBe('access-token');
    expect(sessionStorage.getItem('refresh_token')).toBe('refresh-token');
    expect(sessionStorage.getItem('username')).toBeNull();
    expect(auth.getCurrentUserDisplayName()).toBe('Mudasir Khan');
  });

  it('loads current user once on application initialization and shares the result', () => {
    storeTokens();
    const users: Array<CurrentUser | null> = [];
    auth.currentUser$.subscribe(user => users.push(user));

    auth.initializeCurrentUser();
    auth.initializeCurrentUser();

    const requests = httpMock.match(`${authUrl}/me/`);
    expect(requests).toHaveLength(1);
    requests[0].flush(currentUser);

    expect(auth.getCurrentUserDisplayName()).toBe('Mudasir Khan');
    expect(users).toEqual([null, currentUser]);
  });

  it('refreshes an expired access token before protected navigation', () => {
    sessionStorage.setItem('access_token', accessTokenWithExpiry(Date.now() / 1000 - 60));
    sessionStorage.setItem('refresh_token', 'refresh-secret');
    let allowed = false;

    auth.ensureValidAccessToken().subscribe(value => allowed = value);
    const refresh = httpMock.expectOne(`${authUrl}/refresh/`);
    refresh.flush({
      access: accessTokenWithExpiry(Date.now() / 1000 + 300),
      refresh: 'rotated-refresh'
    });

    expect(allowed).toBe(true);
    expect(sessionStorage.getItem('refresh_token')).toBe('rotated-refresh');
  });

  it('rejects an invalid refresh token and clears both stored tokens', () => {
    sessionStorage.setItem('access_token', accessTokenWithExpiry(Date.now() / 1000 - 60));
    sessionStorage.setItem('refresh_token', 'invalid-refresh');
    let allowed = true;

    auth.ensureValidAccessToken().subscribe(value => allowed = value);
    httpMock.expectOne(`${authUrl}/refresh/`).flush(
      { detail: 'Invalid refresh token' },
      { status: 401, statusText: 'Unauthorized' }
    );

    expect(allowed).toBe(false);
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
  });

  it('does not refresh when the refresh token is missing', () => {
    sessionStorage.setItem('access_token', accessTokenWithExpiry(Date.now() / 1000 - 60));
    let allowed = true;
    auth.ensureValidAccessToken().subscribe(value => allowed = value);

    expect(allowed).toBe(false);
    expect(httpMock.match(`${authUrl}/refresh/`)).toHaveLength(0);
  });

  it('shares one refresh request across concurrent authentication checks', () => {
    sessionStorage.setItem('access_token', accessTokenWithExpiry(Date.now() / 1000 - 60));
    sessionStorage.setItem('refresh_token', 'refresh-secret');
    const results: boolean[] = [];
    auth.ensureValidAccessToken().subscribe(value => results.push(value));
    auth.ensureValidAccessToken().subscribe(value => results.push(value));

    const requests = httpMock.match(`${authUrl}/refresh/`);
    expect(requests).toHaveLength(1);
    requests[0].flush({ access: accessTokenWithExpiry(Date.now() / 1000 + 300) });

    expect(results).toEqual([true, true]);
  });

  it('shares refresh between current-user initialization and a protected-route check', () => {
    sessionStorage.setItem('access_token', accessTokenWithExpiry(Date.now() / 1000 - 60));
    sessionStorage.setItem('refresh_token', 'refresh-secret');
    auth.initializeCurrentUser();

    httpMock.expectOne(`${authUrl}/me/`).flush(
      {}, { status: 401, statusText: 'Unauthorized' }
    );
    const routeResults: boolean[] = [];
    auth.ensureValidAccessToken().subscribe(value => routeResults.push(value));

    const refreshRequests = httpMock.match(`${authUrl}/refresh/`);
    expect(refreshRequests).toHaveLength(1);
    refreshRequests[0].flush({
      access: accessTokenWithExpiry(Date.now() / 1000 + 300),
      refresh: 'rotated-refresh'
    });
    httpMock.expectOne(`${authUrl}/me/`).flush(currentUser);

    expect(routeResults).toEqual([true]);
    expect(auth.getCurrentUserDisplayName()).toBe('Mudasir Khan');
  });

  it('does not request current user without an access token', () => {
    auth.initializeCurrentUser();
    expect(httpMock.match(`${authUrl}/me/`)).toHaveLength(0);
    expect(auth.getCurrentUserDisplayName()).toBe('User');
  });

  it('clears cached identity and tokens after failed login authentication', () => {
    storeTokens();
    let failed = false;
    auth.login('wrong@example.com', 'wrong-password').subscribe({ error: () => failed = true });
    httpMock.expectOne(`${authUrl}/login/`).flush(
      { detail: 'No active account found with the given credentials' },
      { status: 401, statusText: 'Unauthorized' }
    );

    expect(failed).toBe(true);
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
    expect(auth.getCurrentUserDisplayName()).toBe('User');
  });

  it('shares an in-flight current-user request with later consumers', () => {
    storeTokens();
    auth.loadCurrentUser().subscribe();
    auth.loadCurrentUser().subscribe();

    const requests = httpMock.match(`${authUrl}/me/`);
    expect(requests).toHaveLength(1);
    requests[0].flush(currentUser);
    expect(auth.getCurrentUserDisplayName()).toBe('Mudasir Khan');
  });

  it('applies the required display-name fallbacks', () => {
    expect(auth.getCurrentUserDisplayName({ ...currentUser, full_name: '' })).toBe('Mudasir Khan');
    expect(auth.getCurrentUserDisplayName({
      ...currentUser, full_name: '', first_name: '', last_name: '', username: 'mkhan'
    })).toBe('mkhan');
    expect(auth.getCurrentUserDisplayName({ ...currentUser, full_name: '', first_name: '', last_name: '' }))
      .toBe('mudasir@example.com');
    expect(auth.getCurrentUserDisplayName({ ...currentUser, full_name: '', first_name: '', last_name: '', username: '' }))
      .toBe('mudasir@example.com');
    expect(auth.getCurrentUserDisplayName(null)).toBe('User');
  });

  it('clears the shared user and exposes an error when current-user loading fails', () => {
    storeTokens();
    auth.loadCurrentUser().subscribe({ error: () => undefined });
    httpMock.expectOne(`${authUrl}/me/`).flush({}, { status: 500, statusText: 'Server Error' });

    expect(auth.getCurrentUserDisplayName()).toBe('User');
    let error = '';
    auth.currentUserError$.subscribe(value => error = value);
    expect(error).toContain('could not be loaded');
  });

  it('sends refresh token, clears local auth state and redirects after logout', () => {
    storeTokens();
    sessionStorage.setItem('username', 'must-be-cleared');
    auth.loadCurrentUser().subscribe();
    httpMock.expectOne(`${authUrl}/me/`).flush(currentUser);

    auth.logout().subscribe();

    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
    expect(auth.getCurrentUserDisplayName()).toBe('User');
    const request = httpMock.expectOne(`${authUrl}/logout/`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ refresh: 'refresh-secret' });
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ detail: 'Logout successful.' });

    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(httpMock.match(`${authUrl}/refresh/`)).toHaveLength(0);
  });

  it('clears tokens and redirects if the logout API fails', () => {
    storeTokens();
    auth.logout().subscribe();
    httpMock.expectOne(`${authUrl}/logout/`).flush({}, { status: 400, statusText: 'Bad Request' });

    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
    expect(auth.getCurrentUserDisplayName()).toBe('User');
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('shares one logout request when invoked repeatedly', () => {
    storeTokens();
    auth.logout().subscribe();
    auth.logout().subscribe();
    const requests = httpMock.match(`${authUrl}/logout/`);

    expect(requests).toHaveLength(1);
    requests[0].flush({ detail: 'Logout successful.' });
    expect(router.navigate).toHaveBeenCalledOnce();
  });

  it('does not request logout or redirect again if there is no refresh token and already at login', () => {
    router.url = '/login';
    auth.logout().subscribe();
    expect(httpMock.match(`${authUrl}/logout/`)).toHaveLength(0);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
