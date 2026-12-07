export interface DashboardOverview {
  total_assets: number;
  available_assets: number;
  assigned_assets: number;
  under_maintenance_assets: number;
}

export interface DashboardOrganizationSummary {
  total_employees: number;
  total_departments: number;
}

export type AssetDistributionStatus =
  | 'available'
  | 'allocated'
  | 'under_maintenance'
  | 'retired'
  | 'lost';

export interface AssetDistributionItem {
  status: AssetDistributionStatus;
  count: number;
  percentage: number;
}

export interface DashboardAssetDistribution {
  total_assets: number;
  distribution: AssetDistributionItem[];
}

export interface RecentAsset {
  id: number;
  asset_tag: string | null;
  name: string;
  category: string;
  brand: string;
  model: string;
  purchase_date: string | null;
  status: AssetDistributionStatus;
}

export interface RecentAssetsResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: RecentAsset[];
}
