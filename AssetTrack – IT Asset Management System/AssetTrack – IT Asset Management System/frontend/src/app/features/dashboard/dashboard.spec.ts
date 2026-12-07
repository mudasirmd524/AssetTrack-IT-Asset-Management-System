import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';

import {
  DashboardAssetDistribution,
  DashboardOrganizationSummary,
  DashboardOverview,
  RecentAssetsResponse
} from '../../models/dashboard.model';
import { DashboardService } from '../../services/dashboard.service';
import { Auth } from '../../services/auth';
import { Dashboard } from './dashboard';
import { Topbar } from '../../layout/topbar/topbar';

describe('Dashboard', () => {
  const overview: DashboardOverview = {
    total_assets: 12,
    available_assets: 5,
    assigned_assets: 4,
    under_maintenance_assets: 3
  };
  const organization: DashboardOrganizationSummary = {
    total_employees: 7,
    total_departments: 3
  };
  const distribution: DashboardAssetDistribution = {
    total_assets: 8,
    distribution: [
      { status: 'available', count: 2, percentage: 25 },
      { status: 'allocated', count: 3, percentage: 37.5 },
      { status: 'under_maintenance', count: 1, percentage: 12.5 },
      { status: 'retired', count: 1, percentage: 12.5 },
      { status: 'lost', count: 1, percentage: 12.5 }
    ]
  };
  const recentAssets: RecentAssetsResponse = {
    count: 11,
    next: 'http://api.test/dashboard/recent-assets/?page=2&page_size=10',
    previous: null,
    results: [{
      id: 42,
      asset_tag: 'AST-0042',
      name: 'ThinkPad X1 Carbon',
      category: 'Laptop',
      brand: 'Lenovo',
      model: 'X1 Carbon Gen 12',
      purchase_date: '2026-11-20',
      status: 'available'
    }]
  };

  async function createFixture(
    getOverview = vi.fn(() => of(overview)),
    getOrganizationSummary = vi.fn(() => of(organization)),
    getAssetDistribution = vi.fn(() => of(distribution)),
    getRecentAssets: (page?: number, pageSize?: number) => Observable<RecentAssetsResponse> = vi.fn(() => of(recentAssets)),
    currentUserDisplayName$ = new BehaviorSubject('Mudasir')
  ) {
    TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        { provide: DashboardService, useValue: { getOverview, getOrganizationSummary, getAssetDistribution, getRecentAssets } },
        { provide: Auth, useValue: { currentUserDisplayName$ } }
      ]
    });
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, dashboard: fixture.componentInstance, getOverview, getOrganizationSummary, getAssetDistribution, getRecentAssets };
  }

  it('loads only once and displays the four API metric values', async () => {
    const getOverview = vi.fn(() => of(overview));
    const { fixture, dashboard, getOrganizationSummary, getAssetDistribution } = await createFixture(getOverview);
    expect(getOverview).toHaveBeenCalledOnce();
    expect(getOrganizationSummary).toHaveBeenCalledOnce();
    expect(getAssetDistribution).toHaveBeenCalledOnce();
    expect(dashboard.overview()).toEqual(overview);
    expect(fixture.nativeElement.querySelector('.welcome-message')?.textContent?.trim())
      .toBe('Welcome back, Mudasir');
    const values = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.metrics-grid .metric-value')]
      .map((element) => element.textContent?.trim());
    expect(values).toEqual(['12', '5', '4', '3']);
    expect([...fixture.nativeElement.querySelectorAll('.metrics-grid .metric-note')]
      .map((element: Element) => element.textContent?.trim()))
      .toEqual(['Active inventory', '41.7% of active inventory', '33.3% of active inventory', '25.0% of active inventory']);
    expect(fixture.nativeElement.textContent).not.toContain('this quarter');
    expect(dashboard.organizationSummary()).toEqual(organization);
    expect(fixture.nativeElement.textContent).toContain('Total Employees');
    expect(fixture.nativeElement.textContent).toContain('Total Departments');
    expect([...fixture.nativeElement.querySelectorAll('.organization-metric-card .metric-value')]
      .map((element) => element.textContent?.trim())).toEqual(['7', '3']);
    expect(dashboard.assetDistribution()).toEqual(distribution);
    expect(fixture.nativeElement.querySelector('.status-total-value')?.textContent?.trim()).toBe('8');
    expect([...fixture.nativeElement.querySelectorAll('.status-row-heading')].length).toBe(5);
    expect(fixture.nativeElement.textContent).toContain('Retired');
    expect(fixture.nativeElement.textContent).toContain('Lost');
    expect(fixture.nativeElement.textContent).toContain('AST-0042');
    expect(fixture.nativeElement.textContent).toContain('ThinkPad X1 Carbon');
    expect(fixture.nativeElement.textContent).toContain('Laptop');
    expect(fixture.nativeElement.textContent).toContain('Lenovo');
    expect(fixture.nativeElement.textContent).toContain('X1 Carbon Gen 12');
    expect(fixture.nativeElement.textContent).toContain('Nov 20, 2026');
    expect(fixture.nativeElement.textContent).toContain('Showing 1-10 of 11 assets');
    expect(fixture.nativeElement.querySelector('.activity-table')?.textContent).not.toContain('created_at');
    fixture.destroy();
  });

  it('updates the greeting when shared authenticated user data changes', async () => {
    const displayName$ = new BehaviorSubject('Mudasir Khan');
    const { fixture } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(distribution)),
      vi.fn(() => of(recentAssets)), displayName$
    );
    expect(fixture.nativeElement.querySelector('.welcome-message')?.textContent?.trim())
      .toBe('Welcome back, Mudasir Khan');

    displayName$.next('mudasir@example.com');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.welcome-message')?.textContent?.trim())
      .toBe('Welcome back, mudasir@example.com');
    fixture.destroy();
  });

  it('shares the authenticated display name between Topbar and Dashboard', async () => {
    const displayName$ = new BehaviorSubject('Mudasir Khan');
    TestBed.configureTestingModule({
      imports: [Dashboard, Topbar],
      providers: [
        {
          provide: DashboardService,
          useValue: {
            getOverview: () => of(overview),
            getOrganizationSummary: () => of(organization),
            getAssetDistribution: () => of(distribution),
            getRecentAssets: () => of(recentAssets)
          }
        },
        { provide: Auth, useValue: { currentUserDisplayName$: displayName$, logout: () => of(undefined) } }
      ]
    });

    const dashboardFixture = TestBed.createComponent(Dashboard);
    const topbarFixture = TestBed.createComponent(Topbar);
    dashboardFixture.detectChanges();
    topbarFixture.detectChanges();
    await dashboardFixture.whenStable();
    dashboardFixture.detectChanges();

    expect(dashboardFixture.nativeElement.querySelector('.welcome-message')?.textContent)
      .toContain('Mudasir Khan');
    expect(topbarFixture.componentInstance.username()).toBe('Mudasir Khan');

    displayName$.next('mudasir@example.com');
    dashboardFixture.detectChanges();
    topbarFixture.detectChanges();
    expect(dashboardFixture.nativeElement.querySelector('.welcome-message')?.textContent)
      .toContain('mudasir@example.com');
    expect(topbarFixture.componentInstance.username()).toBe('mudasir@example.com');

    dashboardFixture.destroy();
    topbarFixture.destroy();
  });

  it('requests the first recent-assets page once on initialization', async () => {
    const getRecentAssets = vi.fn(() => of(recentAssets));
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(distribution)), getRecentAssets
    );
    expect(getRecentAssets).toHaveBeenCalledOnce();
    expect(getRecentAssets).toHaveBeenCalledWith(1, 10);
    expect(dashboard.recentAssetsResponse()).toEqual(recentAssets);
    fixture.destroy();
  });

  it('shows an independent loading state while recent assets are requested', async () => {
    const pending = new Subject<RecentAssetsResponse>();
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(distribution)), vi.fn(() => pending)
    );
    expect(dashboard.recentAssetsLoading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.recent-assets-loading')).toBeTruthy();
    expect(dashboard.overviewLoading()).toBe(false);
    pending.next(recentAssets);
    fixture.detectChanges();
    expect(dashboard.recentAssetsLoading()).toBe(false);
    fixture.destroy();
  });

  it('requests previous and next pages from the backend and reflects the total count', async () => {
    const secondPage: RecentAssetsResponse = {
      count: 11,
      next: null,
      previous: 'http://api.test/dashboard/recent-assets/?page=1&page_size=10',
      results: [{ ...recentAssets.results[0], id: 43, asset_tag: 'AST-0043', name: 'Dock' }]
    };
    const getRecentAssets = vi.fn((page?: number) => of(page === 1 ? recentAssets : secondPage));
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(distribution)), getRecentAssets
    );
    expect(fixture.nativeElement.textContent).toContain('11 assets');
    const firstPageButtons = [...fixture.nativeElement.querySelectorAll('.recent-assets-page-controls button')] as HTMLButtonElement[];
    expect(firstPageButtons[0].disabled).toBe(true);
    expect(firstPageButtons[1].disabled).toBe(false);
    firstPageButtons[1].click();
    fixture.detectChanges();
    expect(getRecentAssets).toHaveBeenLastCalledWith(2, 10);
    expect(dashboard.recentAssetsPage()).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('AST-0043');
    expect(fixture.nativeElement.textContent).toContain('Showing 11-11 of 11 assets');
    const secondPageButtons = [...fixture.nativeElement.querySelectorAll('.recent-assets-page-controls button')] as HTMLButtonElement[];
    secondPageButtons[0].click();
    fixture.detectChanges();
    expect(getRecentAssets).toHaveBeenLastCalledWith(1, 10);
    fixture.destroy();
  });

  it('shows an empty state and disables pagination when there are no active assets', async () => {
    const empty: RecentAssetsResponse = { count: 0, next: null, previous: null, results: [] };
    const { fixture } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(distribution)), vi.fn(() => of(empty))
    );
    expect(fixture.nativeElement.textContent).toContain('No active assets found.');
    expect(fixture.nativeElement.textContent).toContain('Showing 0-0 of 0 assets');
    expect(fixture.nativeElement.textContent).toContain('Page 1');
    fixture.destroy();
  });

  it('shows a recent-assets error with retry and can recover independently', async () => {
    const getRecentAssets = vi.fn()
      .mockReturnValueOnce(throwError(() => new Error('API unavailable')))
      .mockReturnValueOnce(of(recentAssets));
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(distribution)), getRecentAssets
    );
    expect(dashboard.recentAssetsError()).toContain('could not be loaded');
    expect(fixture.nativeElement.textContent).toContain('Recently added assets could not be loaded.');
    const retryButton = [...fixture.nativeElement.querySelectorAll('button')]
      .find((button: Element) => button.textContent?.includes('Retry')) as HTMLButtonElement;
    retryButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(getRecentAssets).toHaveBeenCalledTimes(2);
    expect(dashboard.recentAssetsError()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('AST-0042');
    expect(dashboard.overview()?.total_assets).toBe(12);
    fixture.destroy();
  });

  it('keeps the last successful page visible when navigation fails and retries the requested page', async () => {
    const secondPage: RecentAssetsResponse = {
      count: 11,
      next: null,
      previous: 'http://api.test/dashboard/recent-assets/?page=1&page_size=10',
      results: [{ ...recentAssets.results[0], id: 43, asset_tag: 'AST-0043', name: 'Dock' }]
    };
    const getRecentAssets = vi.fn()
      .mockReturnValueOnce(of(recentAssets))
      .mockReturnValueOnce(throwError(() => new Error('Page unavailable')))
      .mockReturnValueOnce(of(secondPage));
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(distribution)), getRecentAssets
    );

    const nextButton = [...fixture.nativeElement.querySelectorAll('.recent-assets-page-controls button')][1] as HTMLButtonElement;
    nextButton.click();
    fixture.detectChanges();

    expect(dashboard.recentAssetsPage()).toBe(1);
    expect(dashboard.recentAssetsResponse()).toEqual(recentAssets);
    expect(fixture.nativeElement.textContent).toContain('AST-0042');
    expect(fixture.nativeElement.textContent).toContain('Recently added assets could not be loaded.');
    expect(fixture.nativeElement.textContent).toContain('Page 1');

    const retryButton = [...fixture.nativeElement.querySelectorAll('button')]
      .find((button: Element) => button.textContent?.includes('Retry')) as HTMLButtonElement;
    retryButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getRecentAssets).toHaveBeenLastCalledWith(2, 10);
    expect(dashboard.recentAssetsPage()).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('AST-0043');
    expect(dashboard.recentAssetsError()).toBe('');
    fixture.destroy();
  });

  it('shows loading indicators until the API responds', async () => {
    const pending = new Subject<DashboardOverview>();
    const { fixture, dashboard } = await createFixture(vi.fn(() => pending));
    expect(dashboard.overviewLoading()).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.metric-loading').length).toBe(4);
    pending.next(overview);
    fixture.detectChanges();
    expect(dashboard.overviewLoading()).toBe(false);
    fixture.destroy();
  });

  it('shows an error and leaves metric values blank when the API fails', async () => {
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => throwError(() => new Error('API unavailable')))
    );
    expect(dashboard.overviewError()).toContain('could not be loaded');
    expect(fixture.nativeElement.textContent).toContain('Asset overview could not be loaded.');
    expect([...fixture.nativeElement.querySelectorAll('.metrics-grid .metric-value')]
      .every((element: Element) => !element.textContent?.trim())).toBe(true);
    fixture.destroy();
  });

  it('keeps organization counts usable when asset overview loading fails', async () => {
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => throwError(() => new Error('overview unavailable'))),
      vi.fn(() => of(organization))
    );
    expect(dashboard.overviewError()).toBeTruthy();
    expect(dashboard.organizationError()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('7');
    expect(fixture.nativeElement.textContent).toContain('3');
    fixture.destroy();
  });

  it('handles organization summary errors independently of asset metrics', async () => {
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)),
      vi.fn(() => throwError(() => new Error('organization unavailable')))
    );
    expect(dashboard.overviewError()).toBe('');
    expect(dashboard.organizationError()).toContain('could not be loaded');
    expect([...fixture.nativeElement.querySelectorAll('.metric-value')]
      .slice(0, 4).map((element) => element.textContent?.trim())).toEqual(['12', '5', '4', '3']);
    expect([...fixture.nativeElement.querySelectorAll('.organization-metric-card .metric-value')]
      .every((element: Element) => !element.textContent?.trim())).toBe(true);
    fixture.destroy();
  });

  it('shows an independent chart loading state', async () => {
    const pending = new Subject<DashboardAssetDistribution>();
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => pending)
    );
    expect(dashboard.assetDistributionLoading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.distribution-loading')).toBeTruthy();
    expect(dashboard.overviewLoading()).toBe(false);
    pending.next(distribution);
    fixture.detectChanges();
    expect(dashboard.assetDistributionLoading()).toBe(false);
    fixture.destroy();
  });

  it('handles an all-zero distribution without calculating fallback values', async () => {
    const emptyDistribution: DashboardAssetDistribution = {
      total_assets: 0,
      distribution: distribution.distribution.map((item) => ({ ...item, count: 0, percentage: 0 }))
    };
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)), vi.fn(() => of(emptyDistribution))
    );
    expect(dashboard.assetDistribution()?.total_assets).toBe(0);
    expect(dashboard.assetStatuses().map((item) => [item.count, item.percentage]))
      .toEqual([[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]);
    expect(fixture.nativeElement.querySelector('.status-total-value')?.textContent?.trim()).toBe('0');
    fixture.destroy();
  });

  it('shows zero percentages when the asset overview has no inventory', async () => {
    const emptyOverview: DashboardOverview = {
      total_assets: 0,
      available_assets: 0,
      assigned_assets: 0,
      under_maintenance_assets: 0
    };
    const { fixture } = await createFixture(vi.fn(() => of(emptyOverview)));

    expect([...fixture.nativeElement.querySelectorAll('.metrics-grid .metric-note')]
      .map((element: Element) => element.textContent?.trim()))
      .toEqual(['Active inventory', '0.0% of active inventory', '0.0% of active inventory', '0.0% of active inventory']);
    fixture.destroy();
  });

  it('shows a chart error without affecting other Dashboard data', async () => {
    const { fixture, dashboard } = await createFixture(
      vi.fn(() => of(overview)), vi.fn(() => of(organization)),
      vi.fn(() => throwError(() => new Error('distribution unavailable')))
    );
    expect(dashboard.assetDistributionError()).toContain('could not be loaded');
    expect(dashboard.overview()?.total_assets).toBe(12);
    expect(dashboard.organizationSummary()?.total_employees).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('Asset distribution could not be loaded.');
    expect([...fixture.nativeElement.querySelectorAll('.metrics-grid .metric-value')]
      .map((el) => el.textContent?.trim())).toEqual(['12', '5', '4', '3']);
    fixture.destroy();
  });
});
