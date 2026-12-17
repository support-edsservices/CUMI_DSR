// File: frontend/data/navigation.ts

import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  FilePlus2,
  History,
  Database,
  BellRing,
  GitBranch,
  UserCheck,
  // Optional Master Data child icons
  Building2,
  Store,
  CreditCard,
  FileText,
  Coins,
  Anchor,
  Globe,
  Truck,
  Ship,
  Briefcase,
  Factory,
  Package,
  TrendingUp
} from 'lucide-react';

export interface NavChild {
  label: string;
  href: string;
  icon?: LucideIcon;
}

export interface NavItem {
  label: string;
  href?: string;
  icon: LucideIcon;
  badge?: string | number;
  badgeColor?: 'green' | 'red' | 'blue';
  children?: NavChild[];
}

export interface NavSection {
  title: string;
  adminOnly?: boolean;
  items: NavItem[];
}

export const navSections: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', href: '/', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Supply Chain',
    items: [
      { label: 'New Entry', href: '/shipment-register/entry', icon: FilePlus2 },
      { label: 'History', href: '/shipment-register/history', icon: History },
      {
        label: 'Master Data',
        icon: Database,
        children: [
          { label: 'Divisions', href: '/masters/divisions', icon: Building2 },
          { label: 'Vendors', href: '/masters/vendors', icon: Store },
          { label: 'Payment Terms', href: '/masters/payment-terms', icon: CreditCard },
          { label: 'Inco Terms', href: '/masters/inco-terms', icon: FileText },
          { label: 'Currencies', href: '/masters/currencies', icon: Coins },
          { label: 'Ports', href: '/masters/ports', icon: Anchor },
          { label: 'Countries', href: '/masters/countries', icon: Globe },
          { label: 'Freight Forwarders', href: '/masters/freight-forwarders', icon: Truck },
          { label: 'Vessels / Flights', href: '/masters/vessels', icon: Ship },
          { label: 'CHA Agents', href: '/masters/cha-agents', icon: Briefcase },
          { label: 'Suppliers', href: '/masters/suppliers', icon: Factory },
          { label: 'Materials', href: '/masters/materials', icon: Package },
        ],
      },
    ],
  },
  {
    title: 'Cost Analytics',
    items: [
      { label: 'Cost Analysis', href: '/analysis', icon: TrendingUp },
    ],
  },
  {
    title: 'Lifecycle Management',
    items: [
      { label: 'Import Lifecycle', href: '/shipment-register/lifecycle', icon: GitBranch },
    ],
  },
  {
    title: 'Alerts & Notifications',
    items: [
      { label: 'Alerts', href: '/alerts', icon: BellRing },
    ],
  },
  
  {
    title: 'Administration',
    adminOnly: true,
    items: [
      { label: 'User Approvals', href: '/admin/users', icon: UserCheck },
    ],
  },
];