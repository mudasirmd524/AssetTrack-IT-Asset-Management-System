import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import {
  AssetMaintenance,
  CreateAssetMaintenance,
  MaintenanceStatus
} from '../models/maintenance.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class MaintenanceService {
  private readonly apiUrl = `${environment.apiUrl}/maintenance/`;

  constructor(private http: HttpClient) {}

  getMaintenance(
    search = '',
    status = '',
    assetId?: number | null
  ): Observable<AssetMaintenance[]> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    if (status && status !== 'all') params = params.set('status', status);
    if (assetId != null) params = params.set('asset', assetId);
    return this.http.get<AssetMaintenance[]>(this.apiUrl, { params });
  }

  getMaintenanceById(id: number): Observable<AssetMaintenance> {
    return this.http.get<AssetMaintenance>(`${this.apiUrl}${id}/`);
  }

  createMaintenance(payload: CreateAssetMaintenance): Observable<AssetMaintenance> {
    return this.http.post<AssetMaintenance>(this.apiUrl, payload);
  }

  updateMaintenance(id: number, payload: {
    issue_title?: string;
    description?: string;
    reported_date?: string;
    status?: MaintenanceStatus;
    vendor?: string;
    cost?: string | number | null;
    completed_date?: string | null;
    notes?: string;
  }): Observable<AssetMaintenance> {
    return this.http.patch<AssetMaintenance>(`${this.apiUrl}${id}/`, payload);
  }
}
