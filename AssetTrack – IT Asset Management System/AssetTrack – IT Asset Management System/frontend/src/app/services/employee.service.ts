import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Employee } from '../models/employee.model';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class EmployeeService {
  private readonly apiUrl = `${environment.apiUrl}/employees/`;

  constructor(private http: HttpClient) {}

  getEmployees(status: string = 'active', search = ''): Observable<Employee[]> {
    let params = new HttpParams().set('status', status);

    if (search.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<Employee[]>(this.apiUrl, { params });
  }

  createEmployee(employee: Employee): Observable<Employee> {
    return this.http.post<Employee>(this.apiUrl, employee);
  }

  updateEmployee(id: number, employee: Employee): Observable<Employee> {
    return this.http.put<Employee>(`${this.apiUrl}${id}/`, employee);
  }

  deactivateEmployee(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}${id}/`);
  }

  restoreEmployee(id: number): Observable<Employee> {
    return this.http.patch<Employee>(`${this.apiUrl}${id}/`, {
      is_active: true
    });
  }
}
