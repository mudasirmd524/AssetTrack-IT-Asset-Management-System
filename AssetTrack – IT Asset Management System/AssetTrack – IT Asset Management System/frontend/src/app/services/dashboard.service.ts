import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import {
  DashboardAssetDistribution,
  DashboardOrganizationSummary,
  DashboardOverview,
  RecentAssetsResponse
} from '../models/dashboard.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly apiUrl = `${environment.apiUrl}/dashboard/overview/`;

  constructor(private http: HttpClient) {}

  getOverview(): Observable<DashboardOverview> {
    return this.http.get<DashboardOverview>(this.apiUrl);
  }

  getOrganizationSummary(): Observable<DashboardOrganizationSummary> {
    return this.http.get<DashboardOrganizationSummary>(`${environment.apiUrl}/dashboard/organization/`);
  }

  getAssetDistribution(): Observable<DashboardAssetDistribution> {
    return this.http.get<DashboardAssetDistribution>(`${environment.apiUrl}/dashboard/asset-distribution/`);
  }

  getRecentAssets(page = 1, pageSize = 10): Observable<RecentAssetsResponse> {
    return this.http.get<RecentAssetsResponse>(`${environment.apiUrl}/dashboard/recent-assets/`, {
      params: { page, page_size: pageSize }
    });
  }
}
