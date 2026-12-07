import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, Signal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PrimeTemplate } from 'primeng/api';
import { Card } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';

import {
  AssetDistributionStatus,
  DashboardAssetDistribution,
  DashboardOrganizationSummary,
  DashboardOverview
} from '../../models/dashboard.model';
import { DashboardService } from '../../services/dashboard.service';
import { Auth } from '../../services/auth';
import { RecentAsset, RecentAssetsResponse } from '../../models/dashboard.model';
import { Subscription } from 'rxjs';

interface DashboardMetric {
  label: string;
  valueKey: keyof DashboardOverview;
  icon: string;
}

interface OrganizationMetric {
  label: string;
  valueKey: keyof DashboardOrganizationSummary;
  note: string;
  icon: string;
}

interface AssetStatus {
  status: AssetDistributionStatus;
  label: string;
  count: number;
  percentage: number;
  tone: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [ButtonModule, Card, DatePipe, DecimalPipe, MessageModule, PrimeTemplate, ProgressSpinnerModule, TableModule, Tag],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit, OnDestroy {
  readonly overview = signal<DashboardOverview | null>(null);
  readonly overviewLoading = signal(true);
  readonly overviewError = signal('');
  readonly organizationSummary = signal<DashboardOrganizationSummary | null>(null);
  readonly organizationLoading = signal(true);
  readonly organizationError = signal('');
  readonly assetDistribution = signal<DashboardAssetDistribution | null>(null);
  readonly assetDistributionLoading = signal(true);
  readonly assetDistributionError = signal('');
  readonly recentAssetsResponse = signal<RecentAssetsResponse | null>(null);
  readonly recentAssetsLoading = signal(true);
  readonly recentAssetsError = signal('');
  readonly recentAssetsPage = signal(1);
  readonly recentAssetsRequestedPage = signal(1);
  readonly recentAssetsPageSize = 10;
  private recentAssetsRequest?: Subscription;

  readonly welcomeName: Signal<string>;

  constructor(private dashboardService: DashboardService, auth: Auth) {
    this.welcomeName = toSignal(auth.currentUserDisplayName$, { initialValue: 'User' });
  }

  ngOnInit(): void {
    this.dashboardService.getOverview().subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.overviewLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading dashboard overview:', error);
        this.overviewError.set('Asset overview could not be loaded.');
        this.overviewLoading.set(false);
      }
    });
    this.dashboardService.getOrganizationSummary().subscribe({
      next: (summary) => {
        this.organizationSummary.set(summary);
        this.organizationLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading Dashboard organization summary:', error);
        this.organizationError.set('Organization summary could not be loaded.');
        this.organizationLoading.set(false);
      }
    });
    this.dashboardService.getAssetDistribution().subscribe({
      next: (distribution) => {
        this.assetDistribution.set(distribution);
        this.assetDistributionLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading Dashboard asset distribution:', error);
        this.assetDistributionError.set('Asset distribution could not be loaded.');
        this.assetDistributionLoading.set(false);
      }
    });
    this.loadRecentAssets();
  }

  ngOnDestroy(): void {
    this.recentAssetsRequest?.unsubscribe();
  }

  loadRecentAssets(page = this.recentAssetsRequestedPage()): void {
    this.recentAssetsRequest?.unsubscribe();
    this.recentAssetsRequestedPage.set(page);
    this.recentAssetsLoading.set(true);
    this.recentAssetsError.set('');
    this.recentAssetsRequest = this.dashboardService.getRecentAssets(page, this.recentAssetsPageSize).subscribe({
      next: (response) => {
        this.recentAssetsResponse.set(response);
        this.recentAssetsPage.set(page);
        this.recentAssetsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error loading recently added assets:', error);
        this.recentAssetsError.set('Recently added assets could not be loaded.');
        this.recentAssetsLoading.set(false);
      }
    });
  }

  previousRecentAssetsPage(): void {
    if (this.recentAssetsResponse()?.previous) this.loadRecentAssets(this.recentAssetsPage() - 1);
  }

  nextRecentAssetsPage(): void {
    if (this.recentAssetsResponse()?.next) this.loadRecentAssets(this.recentAssetsPage() + 1);
  }

  recentAssetsRangeStart(): number {
    const response = this.recentAssetsResponse();
    return !response || response.count === 0 ? 0 : (this.recentAssetsPage() - 1) * this.recentAssetsPageSize + 1;
  }

  recentAssetsRangeEnd(): number {
    const response = this.recentAssetsResponse();
    return response ? Math.min(this.recentAssetsPage() * this.recentAssetsPageSize, response.count) : 0;
  }

  assetStatusLabel(asset: RecentAsset): string {
    return this.statusPresentation[asset.status]?.label ?? asset.status;
  }

  assetStatusSeverity(asset: RecentAsset): 'success' | 'info' | 'warn' | 'danger' {
    if (asset.status === 'available') return 'success';
    if (asset.status === 'allocated') return 'info';
    if (asset.status === 'under_maintenance') return 'warn';
    return 'danger';
  }

  readonly metrics: DashboardMetric[] = [
    {
      label: 'Total Assets',
      valueKey: 'total_assets',
      icon: 'pi pi-box',
    },
    {
      label: 'Available Assets',
      valueKey: 'available_assets',
      icon: 'pi pi-check-circle',
    },
    {
      label: 'Assigned Assets',
      valueKey: 'assigned_assets',
      icon: 'pi pi-users',
    },
    {
      label: 'Under Maintenance',
      valueKey: 'under_maintenance_assets',
      icon: 'pi pi-wrench',
    },
  ];

  metricNote(metric: DashboardMetric): string {
    const data = this.overview();
    if (!data) return '';
    if (metric.valueKey === 'total_assets') return 'Active inventory';

    const percentage = data.total_assets === 0
      ? 0
      : (data[metric.valueKey] / data.total_assets) * 100;
    return `${percentage.toFixed(1)}% of active inventory`;
  }

  readonly organizationMetrics: OrganizationMetric[] = [
    { label: 'Total Employees', valueKey: 'total_employees', note: 'Active employees', icon: 'pi pi-users' },
    { label: 'Total Departments', valueKey: 'total_departments', note: 'Active departments', icon: 'pi pi-sitemap' }
  ];

  readonly statusPresentation: Record<AssetDistributionStatus, { label: string; tone: string }> = {
    available: { label: 'Available', tone: 'available' },
    allocated: { label: 'Assigned', tone: 'assigned' },
    under_maintenance: { label: 'Under maintenance', tone: 'maintenance' },
    retired: { label: 'Retired', tone: 'retired' },
    lost: { label: 'Lost', tone: 'lost' }
  };

  assetStatuses(): AssetStatus[] {
    return (this.assetDistribution()?.distribution ?? []).map((item) => ({
      ...item,
      ...this.statusPresentation[item.status]
    }));
  }
}
