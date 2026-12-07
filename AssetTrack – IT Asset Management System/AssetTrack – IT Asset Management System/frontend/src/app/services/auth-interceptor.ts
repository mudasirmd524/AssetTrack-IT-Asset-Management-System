import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, switchMap, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { Auth } from './auth';

let loginRedirectPending = false;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const loginUrl = `${environment.apiUrl}/auth/login/`;
  const refreshUrl = `${environment.apiUrl}/auth/refresh/`;
  const logoutUrl = `${environment.apiUrl}/auth/logout/`;

  if (req.url === loginUrl || req.url === refreshUrl || req.url === logoutUrl) {
    return next(req);
  }

  const auth = inject(Auth);
  const router = inject(Router);
  const token = auth.getAccessToken();
  const authorizedRequest = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authorizedRequest).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }

      const latestToken = auth.getAccessToken();
      if (latestToken && latestToken !== token) {
        return next(req.clone({ setHeaders: { Authorization: `Bearer ${latestToken}` } }));
      }

      const refreshToken = sessionStorage.getItem('refresh_token');
      if (!refreshToken) {
        auth.clearTokens();
        redirectToLogin(router);
        return throwError(() => error);
      }

      return auth.refreshTokens().pipe(
        map(response => response.access),
        catchError(refreshError => {
          auth.clearTokens();
          redirectToLogin(router);
          return throwError(() => refreshError);
        }),
        switchMap(accessToken => next(
          req.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } })
        ))
      );
    })
  );
};

function redirectToLogin(router: Router): void {
  if (loginRedirectPending || router.url.startsWith('/login')) {
    return;
  }

  const currentUrl = router.url;
  const returnUrl = currentUrl.startsWith('/') && !currentUrl.startsWith('//')
    ? currentUrl
    : undefined;

  loginRedirectPending = true;
  void router.navigate(['/login'], {
    queryParams: returnUrl ? { returnUrl } : undefined
  }).then(() => {
    loginRedirectPending = false;
  }, () => {
    loginRedirectPending = false;
  });
}
