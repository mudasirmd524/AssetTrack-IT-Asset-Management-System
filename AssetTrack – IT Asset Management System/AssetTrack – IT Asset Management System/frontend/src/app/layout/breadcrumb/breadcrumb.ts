import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MenuItem, PrimeTemplate } from 'primeng/api';
import { Breadcrumb as PrimeBreadcrumb } from 'primeng/breadcrumb';
import { filter } from 'rxjs';

@Component({
  selector: 'app-breadcrumb',
  standalone: true,
  imports: [PrimeBreadcrumb, PrimeTemplate, RouterLink],
  templateUrl: './breadcrumb.html',
  styleUrl: './breadcrumb.scss',
})
export class Breadcrumb {
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);

  readonly items = signal<MenuItem[]>([]);
  readonly home: MenuItem = {
    icon: 'pi pi-home',
    routerLink: ['/'],
    routerLinkActiveOptions: { exact: true },
  };

  constructor() {
    this.updateItems();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.updateItems());
  }

  private updateItems(): void {
    const routeSnapshots = this.activatedRoute.snapshot.pathFromRoot;
    const entries: MenuItem[] = [];
    const segments: string[] = [];

    for (const route of routeSnapshots) {
      segments.push(...route.url.map((segment) => segment.path));

      const label = route.routeConfig?.data?.['breadcrumb'];
      if (typeof label !== 'string' || label.trim().length === 0) {
        continue;
      }

      entries.push({
        label: label.trim(),
        routerLink: ['/', ...segments],
        routerLinkActiveOptions: { exact: true },
      });
    }

    this.items.set(
      entries.map((item, index) =>
        index === entries.length - 1
          ? { label: item.label, disabled: true }
          : item,
      ),
    );
  }
}
