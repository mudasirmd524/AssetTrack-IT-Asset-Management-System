import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Department } from '../models/department.model';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class DepartmentService {

  private apiUrl = `${environment.apiUrl}/departments/`;

  constructor(private http: HttpClient) {}

  // Get departments by status
  getDepartments(status: string = 'active', search = ''): Observable<Department[]> {
    let params = new HttpParams().set('status', status);

    if (search.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<Department[]>(this.apiUrl, { params });
  }

  // Create department
  createDepartment(department: Department): Observable<Department> {
    return this.http.post<Department>(this.apiUrl, department);
  }

  // Update department
  updateDepartment(id: number, department: Department): Observable<Department> {
    return this.http.put<Department>(`${this.apiUrl}${id}/`, department);
  }

  // Soft delete department
  deleteDepartment(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}${id}/`);
  }

  // Restore department
  restoreDepartment(id: number): Observable<Department> {
    return this.http.patch<Department>(
      `${this.apiUrl}${id}/`,
      { is_active: true }
    );
  }
}
