import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Asset } from '../models/asset.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AssetService {
  private readonly apiUrl = `${environment.apiUrl}/assets/`;

  constructor(private http: HttpClient) {}

  getAssets(recordStatus = 'active', search = '', categoryId?: number | null): Observable<Asset[]> {
    let params = new HttpParams().set('status', recordStatus);
    if (search.trim()) params = params.set('search', search.trim());
    if (categoryId != null) params = params.set('category', categoryId);
    return this.http.get<Asset[]>(this.apiUrl, { params });
  }

  createAsset(asset: Partial<Asset>): Observable<Asset> {
    return this.http.post<Asset>(this.apiUrl, asset);
  }

  updateAsset(id: number, asset: Partial<Asset>): Observable<Asset> {
    return this.http.put<Asset>(`${this.apiUrl}${id}/`, asset);
  }

  deactivateAsset(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}${id}/`);
  }

  restoreAsset(id: number): Observable<Asset> {
    return this.http.patch<Asset>(`${this.apiUrl}${id}/`, { is_active: true });
  }
}
