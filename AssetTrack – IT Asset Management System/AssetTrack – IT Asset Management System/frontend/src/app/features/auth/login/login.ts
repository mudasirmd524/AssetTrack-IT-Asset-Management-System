
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { Auth } from '../../../services/auth';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './login.html',
  // styleUrl: './login.scss'
  styleUrl: './login.css'
})
export class Login {

  email = '';
  password = '';

  loading = false;
  errorMessage = '';

  constructor(
    private authService: Auth,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  login(): void {

    if (!this.email || !this.password) {
      this.errorMessage = 'Please enter email and password.';
      return;
    }

    this.loading = true;
    this.errorMessage = '';

    this.authService.login(this.email, this.password).subscribe({

      next: () => {
        this.loading = false;
        this.router.navigateByUrl(this.getSafeReturnUrl());
      },

      error: (error) => {
        this.loading = false;

        this.errorMessage =
          error.error?.detail || 'Invalid email or password.';
      }

    });
  }

  private getSafeReturnUrl(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (!returnUrl || !returnUrl.startsWith('/') || returnUrl.startsWith('//') || returnUrl.includes('\\')) {
      return '/dashboard';
    }

    try {
      const tree = this.router.parseUrl(returnUrl);
      const firstSegment = tree.root.children['primary']?.segments[0]?.path;
      return firstSegment === 'login' ? '/dashboard' : returnUrl;
    } catch {
      return '/dashboard';
    }
  }
}
