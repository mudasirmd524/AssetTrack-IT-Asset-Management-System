export type MaintenanceStatus = 'open' | 'in_progress' | 'completed';

export interface AssetMaintenance {
  id: number;
  asset: number;
  asset_tag: string;
  asset_name: string;
  issue_title: string;
  description: string;
  reported_date: string;
  status: MaintenanceStatus;
  vendor: string;
  cost: string | number | null;
  completed_date: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateAssetMaintenance {
  asset: number;
  issue_title: string;
  reported_date: string;
  description?: string;
  status?: 'open';
  vendor?: string;
  cost?: string | number | null;
  completed_date?: string | null;
  notes?: string;
}
