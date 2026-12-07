import { AssetLifecycleStatus } from './asset.model';

export type AllocationStatus = 'allocated' | 'returned';

export interface AssetAllocation {
  id: number;
  asset: number;
  asset_tag: string;
  asset_name: string;
  employee: number;
  employee_id: string;
  employee_name: string;
  assigned_date: string;
  expected_return_date: string | null;
  returned_date: string | null;
  status: AllocationStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateAssetAllocation {
  asset: number;
  employee: number;
  assigned_date: string;
  expected_return_date: string | null;
  notes: string;
}

export interface ReturnAssetAllocation {
  returned_date: string;
  notes?: string;
}

export interface AllocationAssetOption {
  id: number;
  asset_tag: string;
  name: string;
  status: AssetLifecycleStatus;
  is_active: boolean;
  display_label: string;
}
