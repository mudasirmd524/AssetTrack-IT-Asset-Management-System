export type ReportType = 'asset-inventory' | 'allocation' | 'maintenance';

export interface ReportPage<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type ReportQueryParams = Record<string, string | number | null | undefined>;

export type AssetReportStatus =
  | 'available'
  | 'allocated'
  | 'under_maintenance'
  | 'retired'
  | 'lost';

export interface AssetInventoryReportRow {
  id: number;
  asset_tag: string | null;
  name: string;
  category: string;
  brand: string;
  model: string;
  serial_number: string | null;
  purchase_date: string | null;
  purchase_cost: string | number | null;
  vendor: string;
  warranty_end_date: string | null;
  status: AssetReportStatus;
}

export interface AllocationReportRow {
  id: number;
  asset_tag: string | null;
  asset_name: string;
  employee_id: string;
  employee_name: string;
  department: string;
  designation: string;
  assigned_date: string;
  expected_return_date: string | null;
  returned_date: string | null;
  status: 'allocated' | 'returned';
  notes: string;
}

export interface MaintenanceReportRow {
  maintenance_id: number;
  asset_tag: string | null;
  asset_name: string;
  category: string;
  issue_title: string;
  description: string;
  reported_date: string;
  maintenance_status: 'open' | 'in_progress' | 'completed';
  vendor: string;
  cost: string | number | null;
  completed_date: string | null;
  notes: string;
}

export type ReportRow = AssetInventoryReportRow | AllocationReportRow | MaintenanceReportRow;

export interface ReportColumn {
  field: string;
  header: string;
}

export interface ReportOption {
  label: string;
  value: ReportType;
}
