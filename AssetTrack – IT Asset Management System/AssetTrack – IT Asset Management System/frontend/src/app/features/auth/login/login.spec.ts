import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { Auth } from '../../../services/auth';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let router: Router;

  function createLogin(returnUrl: string | null): void {
    TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { login: () => of({ access: 'access', refresh: 'refresh' }) } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}) } }
        }
      ]
    });
    component = TestBed.createComponent(Login).componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  }

  it('uses a safe internal return URL after successful login', () => {
    createLogin('/assets?page=2');
    component.email = 'admin@example.com';
    component.password = 'password';

    component.login();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/assets?page=2');
  });

  it('falls back to dashboard for external or invalid return URLs', () => {
    for (const returnUrl of ['https://example.com', '//example.com', 'assets', '/\\example.com']) {
      TestBed.resetTestingModule();
      createLogin(returnUrl);
      component.email = 'admin@example.com';
      component.password = 'password';

      component.login();

      expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
    }
  });

  it('uses dashboard when no return URL was provided', () => {
    createLogin(null);
    component.email = 'admin@example.com';
    component.password = 'password';

    component.login();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });
});
