import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { ReportPage, ReportQueryParams, ReportRow, ReportType } from '../models/report.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly apiUrl = `${environment.apiUrl}/reports/`;

  constructor(private http: HttpClient) {}

  getReport<T extends ReportRow>(
    report: ReportType,
    filters: ReportQueryParams,
    page = 1,
    pageSize = 10
  ): Observable<ReportPage<T>> {
    const params = this.toHttpParams(filters)
      .set('page', page)
      .set('page_size', pageSize);
    return this.http.get<ReportPage<T>>(`${this.apiUrl}${report}/`, { params });
  }

  exportExcel(report: ReportType, filters: ReportQueryParams): Observable<Blob> {
    const params = this.toHttpParams(filters).set('format', 'xlsx');
    return this.http.get(`${this.apiUrl}${report}/export/`, {
      params,
      responseType: 'blob'
    });
  }

  private toHttpParams(values: ReportQueryParams): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values)) {
      if (value !== null && value !== undefined && String(value).trim() !== '') {
        params = params.set(key, String(value).trim());
      }
    }
    return params;
  }
}
