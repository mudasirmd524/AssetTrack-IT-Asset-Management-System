import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Designation } from '../models/designation.model';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class DesignationService {
  private readonly apiUrl = `${environment.apiUrl}/designations/`;

  constructor(private http: HttpClient) {}

  getDesignations(status: string = 'active', search = ''): Observable<Designation[]> {
    let params = new HttpParams().set('status', status);

    if (search.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<Designation[]>(this.apiUrl, { params });
  }

  getActiveDesignationsForDepartment(departmentId: number): Observable<Designation[]> {
    const params = new HttpParams()
      .set('status', 'active')
      .set('department', departmentId);

    return this.http.get<Designation[]>(this.apiUrl, { params });
  }

  createDesignation(designation: Designation): Observable<Designation> {
    return this.http.post<Designation>(this.apiUrl, designation);
  }

  updateDesignation(id: number, designation: Designation): Observable<Designation> {
    return this.http.put<Designation>(`${this.apiUrl}${id}/`, designation);
  }

  deactivateDesignation(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}${id}/`);
  }

  restoreDesignation(id: number): Observable<Designation> {
    return this.http.patch<Designation>(`${this.apiUrl}${id}/`, {
      is_active: true
    });
  }
}
