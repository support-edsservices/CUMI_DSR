export const MASTER_TYPES = [
  'divisions',
  'vendors',
  'payment-terms',
  'inco-terms',
  'currencies',
  'ports',
  'countries',
  'freight-forwarders',
  'vessels',
  'cha-agents',
  'suppliers',
  'materials',
] as const;

export type MasterType = typeof MASTER_TYPES[number];

export interface MasterEntry {
  id: number;
  name: string;
  code?: string;
  is_active: boolean | number;
  created_at?: string | null;
  updated_at?: string | null;
  payment_type?: string;
  credit_days?: number | null;
  credit_basis?: string | null;
}

export const MASTER_LABELS: Record<MasterType, string> = {
  divisions: 'Divisions',
  vendors: 'Vendors',
  'payment-terms': 'Payment Terms',
  'inco-terms': 'Inco Terms',
  currencies: 'Currencies',
  ports: 'Ports',
  countries: 'Countries',
  'freight-forwarders': 'Freight Forwarders',
  vessels: 'Vessels / Flights',
  'cha-agents': 'CHA Agents',
  suppliers: 'Suppliers',
  materials: 'Materials',
};

export const MASTER_PATHS: Record<MasterType, string> = {
  divisions: '/masters/divisions',
  vendors: '/masters/vendors',
  'payment-terms': '/masters/payment-terms',
  'inco-terms': '/masters/inco-terms',
  currencies: '/masters/currencies',
  ports: '/masters/ports',
  countries: '/masters/countries',
  'freight-forwarders': '/masters/freight-forwarders',
  vessels: '/masters/vessels',
  'cha-agents': '/masters/cha-agents',
  suppliers: '/masters/suppliers',
  materials: '/masters/materials',
};
