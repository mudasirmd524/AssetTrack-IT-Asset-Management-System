import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BehaviorSubject, of } from 'rxjs';
import { Menu } from 'primeng/menu';

import { Auth } from '../../services/auth';
import { Topbar } from './topbar';

describe('Topbar logout action', () => {
  it('runs the shared Auth logout flow from the Sign out menu item', () => {
    const logout = vi.fn(() => of(undefined));
    const currentUserDisplayName$ = new BehaviorSubject('Mudasir Khan');
    TestBed.configureTestingModule({
      imports: [Topbar],
      providers: [{ provide: Auth, useValue: { logout, currentUserDisplayName$ } }]
    });

    const fixture = TestBed.createComponent(Topbar);
    fixture.detectChanges();
    const topbar = fixture.componentInstance;
    const signOut = topbar.profileItems.find(item => item.label === 'Sign out');
    signOut?.command?.({} as never);

    expect(topbar.username()).toBe('Mudasir Khan');
    expect(topbar.profileItems.map(item => item.label)).toEqual(['Sign out']);
    expect(topbar.profileMenuStyle.width).toBe('max-content');
    expect(fixture.debugElement.query(By.directive(Menu))
      .componentInstance.appendTo()).toBe('body');
    expect(logout).toHaveBeenCalledOnce();
    currentUserDisplayName$.next('user@example.com');
    expect(topbar.username()).toBe('user@example.com');
  });
});
