import { Component, input, output } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { Button } from 'primeng/button';
import { PanelMenu } from 'primeng/panelmenu';

@Component({
  selector: 'app-menu-list',
  standalone: true,
  imports: [Button, PanelMenu],
  templateUrl: './menu-list.html',
  styleUrl: './menu-list.scss',
})
export class MenuList {
  readonly collapsed = input(false);
  readonly mobileOpen = input(false);
  readonly itemSelected = output<void>();
  readonly collapseToggle = output<void>();

  readonly menuItems: MenuItem[] = [
    {
      label: 'Dashboard',
      routerLink: ['/dashboard'],
      icon: 'pi pi-home',
      title: 'Dashboard',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Employees',
      routerLink: ['/employees'],
      icon: 'pi pi-users',
      title: 'Employees',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Departments',
      routerLink: ['/departments'],
      icon: 'pi pi-sitemap',
      title: 'Departments',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Designations',
      routerLink: ['/designations'],
      icon: 'pi pi-briefcase',
      title: 'Designations',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Asset Categories',
      routerLink: ['/asset-categories'],
      icon: 'pi pi-tags',
      title: 'Asset Categories',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Assets',
      routerLink: ['/assets'],
      icon: 'pi pi-desktop',
      title: 'Assets',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Asset Allocations',
      routerLink: ['/allocations'],
      icon: 'pi pi-share-alt',
      title: 'Asset Allocations',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Maintenance',
      routerLink: ['/maintenance'],
      icon: 'pi pi-wrench',
      title: 'Maintenance',
      command: () => this.onItemSelected(),
    },
    {
      label: 'Reports',
      routerLink: ['/reports'],
      icon: 'pi pi-chart-bar',
      title: 'Reports',
      command: () => this.onItemSelected(),
    },
  ];

  onItemSelected(): void {
    this.itemSelected.emit();
  }
}
