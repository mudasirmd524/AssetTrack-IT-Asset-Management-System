// import { Routes } from '@angular/router';
// import { MainLayout } from './layout/main-layout/main-layout';

// export const routes: Routes = [
//   {
//     path: '',
//     component: MainLayout,
//     children: [
//       {
//         path: '',
//         redirectTo: 'dashboard',
//         pathMatch: 'full',
//       },
//       {
//         path: 'dashboard',
//         loadComponent: () =>
//           import('./features/dashboard/dashboard').then((module) => module.Dashboard),
//         data: { breadcrumb: 'Dashboard' },
//       },
//       {
//         path: 'departments',
//         loadComponent: () =>
//           import('./features/departments/department-list/department-list')
//             .then((module) => module.DepartmentList),
//         data: { breadcrumb: 'Departments' },
//       },
//     ],
//   },

// ];




import { Routes } from '@angular/router';

import { MainLayout } from './layout/main-layout/main-layout';
import { Login } from './features/auth/login/login';
import { authGuard, guestGuard } from './services/auth.guard';

export const routes: Routes = [

  {
    path: 'login',
    component: Login,
    canActivate: [guestGuard]
  },

  {
    path: '',
    component: MainLayout,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard')
            .then(module => module.Dashboard),
        data: { breadcrumb: 'Dashboard' }
      },
      {
        path: 'departments',
        loadComponent: () =>
          import('./features/departments/department-list/department-list')
            .then(module => module.DepartmentList),
        data: { breadcrumb: 'Departments' }
      },
      {
        path: 'designations',
        loadComponent: () =>
          import('./features/designations/designation-list/designation-list')
            .then(module => module.DesignationList),
        data: { breadcrumb: 'Designations' }
      },
      {
        path: 'employees',
        loadComponent: () =>
          import('./features/employees/employee-list/employee-list')
            .then(module => module.EmployeeList),
        data: { breadcrumb: 'Employees' }
      },
      {
        path: 'asset-categories',
        loadComponent: () =>
          import('./features/asset-categories/asset-category-list/asset-category-list')
            .then(module => module.AssetCategoryList),
        data: { breadcrumb: 'Asset Categories' }
      },
      {
        path: 'assets',
        loadComponent: () =>
          import('./features/assets/asset-list/asset-list')
            .then(module => module.AssetList),
        data: { breadcrumb: 'Assets' }
      },
      {
        path: 'allocations',
        loadComponent: () =>
          import('./features/allocations/allocation-list/allocation-list')
            .then(module => module.AllocationList),
        data: { breadcrumb: 'Asset Allocations' }
      },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/maintenance/maintenance-list/maintenance-list')
            .then(module => module.MaintenanceList),
        data: { breadcrumb: 'Maintenance' }
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./features/reports/reports')
            .then(module => module.Reports),
        data: { breadcrumb: 'Reports' }
      }
    ]
  }
];
