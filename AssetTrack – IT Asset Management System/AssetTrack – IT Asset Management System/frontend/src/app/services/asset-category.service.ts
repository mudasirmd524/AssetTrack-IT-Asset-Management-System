import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { AssetCategory } from '../models/asset-category.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AssetCategoryService {
  private readonly apiUrl = `${environment.apiUrl}/asset-categories/`;

  constructor(private http: HttpClient) {}

  getCategories(status = 'active', search = ''): Observable<AssetCategory[]> {
    let params = new HttpParams().set('status', status);
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<AssetCategory[]>(this.apiUrl, { params });
  }

  createCategory(category: Partial<AssetCategory>): Observable<AssetCategory> {
    return this.http.post<AssetCategory>(this.apiUrl, category);
  }

  updateCategory(id: number, category: Partial<AssetCategory>): Observable<AssetCategory> {
    return this.http.put<AssetCategory>(`${this.apiUrl}${id}/`, category);
  }

  deactivateCategory(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}${id}/`);
  }

  restoreCategory(id: number): Observable<AssetCategory> {
    return this.http.patch<AssetCategory>(`${this.apiUrl}${id}/`, { is_active: true });
  }
}
