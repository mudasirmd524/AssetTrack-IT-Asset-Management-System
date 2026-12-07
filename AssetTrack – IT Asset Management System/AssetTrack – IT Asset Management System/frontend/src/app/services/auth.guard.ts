import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { Auth } from './auth';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);

  return auth.ensureValidAccessToken().pipe(
    map(isAuthenticated => isAuthenticated
      ? true
      : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })
    ),
    catchError(() => of(router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    })))
  );
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);

  return auth.ensureValidAccessToken().pipe(
    map(isAuthenticated => isAuthenticated ? router.createUrlTree(['/dashboard']) : true),
    catchError(() => of(true))
  );
};
