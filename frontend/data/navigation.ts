// File: frontend/data/navigation.ts

import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Users, FilePlus, History, Database,
} from 'lucide-react';

export interface NavChild {
  label: string;
  href: string;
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
      { label: 'New Entry', href: '/shipment-register/entry', icon: FilePlus },
      { label: 'History', href: '/shipment-register/history', icon: History },
      {
        label: 'Master Data',
        icon: Database,
        children: [
          { label: 'Suppliers', href: '/masters/suppliers' },
          { label: 'Ports', href: '/masters/ports' },
          { label: 'CHA Agents', href: '/masters/chas' },
          { label: 'Shipment Modes', href: '/masters/modes' },
          { label: 'Countries', href: '/masters/countries' },
          { label: 'Payment Terms', href: '/masters/payment-terms' },
          { label: 'PRW / Payment Status', href: '/masters/prw' },
          { label: 'Warehouses', href: '/masters/warehouses' },
          { label: 'Materials', href: '/masters/materials' },
          { label: 'Material Ids', href: '/masters/material-id' },
        ],
      },
    ],
  },
  {
    title: 'Administration',
    adminOnly: true,
    items: [
      { label: 'User Approvals', href: '/admin/users', icon: Users },
    ],
  },
];