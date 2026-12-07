export type AssetLifecycleStatus =
  | 'available'
  | 'under_maintenance'
  | 'retired'
  | 'lost';

export interface Asset {
  id: number;
  asset_tag: string;
  name: string;
  category: number;
  brand: string;
  model: string;
  serial_number: string | null;
  purchase_date: string | null;
  purchase_cost: string | number | null;
  vendor: string;
  invoice_number: string;
  warranty_start_date: string | null;
  warranty_end_date: string | null;
  description: string;
  status: AssetLifecycleStatus;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
