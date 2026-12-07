import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, catchError, distinctUntilChanged, finalize, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';

import { environment } from '../../environments/environment';

interface TokenResponse {
  access: string;
  refresh: string;
}

export interface CurrentUser {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  username: string;
  email: string;
}

@Injectable({
  providedIn: 'root'
})
export class Auth {

  private apiUrl = `${environment.apiUrl}/auth`;
  private logoutRequest$: Observable<void> | null = null;
  private refreshRequest$: Observable<TokenResponse> | null = null;
  private logoutRedirectPending = false;
  private currentUserRequest$: Observable<CurrentUser> | null = null;
  private authStateVersion = 0;
  private readonly currentUserSubject = new BehaviorSubject<CurrentUser | null>(null);
  private readonly currentUserLoadingSubject = new BehaviorSubject(false);
  private readonly currentUserErrorSubject = new BehaviorSubject('');

  readonly currentUser$ = this.currentUserSubject.asObservable();
  readonly currentUserLoading$ = this.currentUserLoadingSubject.asObservable();
  readonly currentUserError$ = this.currentUserErrorSubject.asObservable();
  readonly currentUserDisplayName$ = this.currentUser$.pipe(
    map(user => this.getCurrentUserDisplayName(user)),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  constructor(private http: HttpClient, private router: Router) {}

  getAccessToken(): string | null {
    return sessionStorage.getItem('access_token');
  }

  getCurrentUserDisplayName(user = this.currentUserSubject.value): string {
    if (!user) {
      return 'User';
    }

    const fullName = user.full_name?.trim();
    const combinedName = [user.first_name, user.last_name]
      .filter(Boolean)
      .join(' ')
      .trim();

    return fullName || combinedName || user.username?.trim() || user.email?.trim() || 'User';
  }

  initializeCurrentUser(): void {
    if (!this.getAccessToken()) {
      this.clearCurrentUser();
      return;
    }

    this.loadCurrentUser().subscribe({ error: () => undefined });
  }

  loadCurrentUser(): Observable<CurrentUser> {
    if (this.currentUserSubject.value) {
      return of(this.currentUserSubject.value);
    }

    if (this.currentUserRequest$) {
      return this.currentUserRequest$;
    }

    const requestVersion = this.authStateVersion;
    this.currentUserLoadingSubject.next(true);
    this.currentUserErrorSubject.next('');

    const request$ = this.http.get<CurrentUser>(`${this.apiUrl}/me/`).pipe(
      tap(user => {
        if (requestVersion === this.authStateVersion) {
          this.currentUserSubject.next(user);
          this.currentUserErrorSubject.next('');
        }
      }),
      catchError(error => {
        if (requestVersion === this.authStateVersion) {
          this.currentUserSubject.next(null);
          this.currentUserErrorSubject.next('Current user information could not be loaded.');
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (requestVersion === this.authStateVersion) {
          this.currentUserLoadingSubject.next(false);
          this.currentUserRequest$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    this.currentUserRequest$ = request$;
    return request$;
  }

  hasValidAccessToken(): boolean {
    const token = sessionStorage.getItem('access_token');
    if (!token) {
      return false;
    }

    try {
      const payload = token.split('.')[1];
      if (!payload) {
        return false;
      }

      const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
      const claims = JSON.parse(decoded) as { exp?: unknown };

      return typeof claims.exp === 'number' && claims.exp > Date.now() / 1000;
    } catch {
      return false;
    }
  }

  ensureValidAccessToken(): Observable<boolean> {
    if (this.hasValidAccessToken()) {
      return of(true);
    }

    if (!sessionStorage.getItem('refresh_token')) {
      return of(false);
    }

    return this.refreshTokens().pipe(
      map(() => {
        const valid = this.hasValidAccessToken();
        if (!valid) this.clearTokens();
        return valid;
      }),
      catchError(() => {
        this.clearTokens();
        return of(false);
      })
    );
  }

  // Login with email and password
  login(email: string, password: string): Observable<CurrentUser> {
    this.clearTokens();

    return this.http.post<TokenResponse>(
      `${this.apiUrl}/login/`,
      { email, password }
    ).pipe(
      tap(response => {
        sessionStorage.setItem('access_token', response.access);
        sessionStorage.setItem('refresh_token', response.refresh);
        this.authStateVersion++;
        this.currentUserRequest$ = null;
        this.logoutRequest$ = null;
      }),
      switchMap(() => this.loadCurrentUser()),
      catchError(error => {
        this.clearTokens();
        this.currentUserErrorSubject.next('Authentication failed.');
        return throwError(() => error);
      })
    );
  }

  refreshTokens(): Observable<TokenResponse> {
    if (this.refreshRequest$) {
      return this.refreshRequest$;
    }

    const refresh = sessionStorage.getItem('refresh_token');
    if (!refresh) {
      return throwError(() => new Error('A refresh token is unavailable.'));
    }

    const requestVersion = this.authStateVersion;
    this.refreshRequest$ = this.http.post<TokenResponse>(
      `${this.apiUrl}/refresh/`,
      { refresh }
    ).pipe(
      tap(response => {
        if (requestVersion === this.authStateVersion) {
          sessionStorage.setItem('access_token', response.access);
          if (response.refresh) {
            sessionStorage.setItem('refresh_token', response.refresh);
          }
        }
      }),
      finalize(() => {
        this.refreshRequest$ = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    return this.refreshRequest$;
  }

  clearTokens(): void {
    sessionStorage.removeItem('access_token');
    sessionStorage.removeItem('refresh_token');
    this.clearCurrentUser();
  }

  private clearCurrentUser(): void {
    this.authStateVersion++;
    this.currentUserSubject.next(null);
    this.currentUserLoadingSubject.next(false);
    this.currentUserErrorSubject.next('');
    this.currentUserRequest$ = null;
  }

  logout(): Observable<void> {
    if (this.logoutRequest$) {
      return this.logoutRequest$;
    }

    const refresh = sessionStorage.getItem('refresh_token');
    this.clearTokens();

    const request$ = refresh
      ? this.http.post<void>(`${this.apiUrl}/logout/`, { refresh }).pipe(
          map(() => undefined),
          catchError(() => of(undefined))
        )
      : of(undefined);

    this.logoutRequest$ = request$.pipe(
      tap(() => {
        this.redirectAfterLogout();
      }),
      finalize(() => {
        this.logoutRequest$ = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    return this.logoutRequest$;
  }

  private redirectAfterLogout(): void {
    if (this.logoutRedirectPending || this.router.url.startsWith('/login')) {
      return;
    }

    this.logoutRedirectPending = true;
    void this.router.navigate(['/login']).then(() => {
      this.logoutRedirectPending = false;
    }, () => {
      this.logoutRedirectPending = false;
    });
  }
}
