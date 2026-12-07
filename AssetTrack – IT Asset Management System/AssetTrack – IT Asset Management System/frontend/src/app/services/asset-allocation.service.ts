import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import {
  AssetAllocation,
  CreateAssetAllocation,
  ReturnAssetAllocation
} from '../models/asset-allocation.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AssetAllocationService {
  private readonly apiUrl = `${environment.apiUrl}/allocations/`;

  constructor(private http: HttpClient) {}

  getAllocations(search = '', status = '', employeeId?: number | null): Observable<AssetAllocation[]> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    if (status) params = params.set('status', status);
    if (employeeId != null) params = params.set('employee', employeeId);
    return this.http.get<AssetAllocation[]>(this.apiUrl, { params });
  }

  getAssetHistory(assetId: number): Observable<AssetAllocation[]> {
    const params = new HttpParams().set('asset', assetId);
    return this.http.get<AssetAllocation[]>(this.apiUrl, { params });
  }

  getAllocation(id: number): Observable<AssetAllocation> {
    return this.http.get<AssetAllocation>(`${this.apiUrl}${id}/`);
  }

  createAllocation(payload: CreateAssetAllocation): Observable<AssetAllocation> {
    return this.http.post<AssetAllocation>(this.apiUrl, payload);
  }

  updateAllocation(id: number, payload: { expected_return_date?: string | null; notes?: string }): Observable<AssetAllocation> {
    return this.http.patch<AssetAllocation>(`${this.apiUrl}${id}/`, payload);
  }

  returnAllocation(id: number, payload: ReturnAssetAllocation): Observable<AssetAllocation> {
    return this.http.post<AssetAllocation>(`${this.apiUrl}${id}/return/`, payload);
  }
}
