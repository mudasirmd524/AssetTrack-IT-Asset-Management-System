import { Component, output, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MenuItem } from 'primeng/api';
import { Avatar } from 'primeng/avatar';
import { Button } from 'primeng/button';
import { Menu } from 'primeng/menu';
import { take } from 'rxjs';

import { Auth } from '../../services/auth';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [Avatar, Button, Menu],
  templateUrl: './topbar.html',
  styleUrl: './topbar.scss',
})
export class Topbar {
  readonly username: Signal<string>;
  readonly profileMenuStyle = {
    width: 'max-content',
    minWidth: 'max-content',
    maxWidth: 'calc(100vw - 1rem)'
  };

  constructor(private readonly auth: Auth) {
    this.username = toSignal(auth.currentUserDisplayName$, { initialValue: 'User' });
  }

  readonly mobileMenuToggle = output<void>();
  readonly notificationsClick = output<void>();

  readonly profileItems: MenuItem[] = [
    {
      label: 'Sign out',
      icon: 'pi pi-sign-out',
      command: () => this.auth.logout().pipe(take(1)).subscribe()
    },
  ];
}
