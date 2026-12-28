import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { PermissionService } from '../../services/permission.service';
import type { ModuleCode } from '../../../shared/models/permission.model';

export interface SidebarLeafItem {
  readonly kind: 'leaf';
  readonly label: string;
  readonly route: string;
  readonly exact?: boolean;
  /** Leaf is hidden unless the current user holds VIEW on this module. Omitted for leaves (like
   * Dashboard) that aren't tied to a permission-gated module. */
  readonly permission?: ModuleCode;
}

export interface SidebarGroupItem {
  readonly kind: 'group';
  readonly label: string;
  readonly children: SidebarLeafItem[];
}

export interface SidebarSection {
  readonly label: string;
  readonly items: (SidebarLeafItem | SidebarGroupItem)[];
}

export const NAV_SECTIONS: SidebarSection[] = [
  {
    label: 'Overview',
    items: [{ kind: 'leaf', label: 'Dashboard', route: '/dashboard', exact: true }],
  },
  {
    label: 'System',
    items: [
      {
        kind: 'group',
        label: 'Tenant & Organization',
        children: [
          { kind: 'leaf', label: 'Organization Setup', route: '/dashboard/organizations', permission: 'ORGANIZATION' },
          { kind: 'leaf', label: 'Branch Management', route: '/dashboard/branches', permission: 'BRANCH' },
          { kind: 'leaf', label: 'Warehouse Management', route: '/dashboard/warehouses', permission: 'WAREHOUSE' },
          { kind: 'leaf', label: 'Storage Location Management', route: '/dashboard/storage-locations', permission: 'STORAGE_LOCATION' },
        ],
      },
      {
        kind: 'group',
        label: 'Settings',
        children: [
          { kind: 'leaf', label: 'General Settings', route: '/dashboard/general-settings', permission: 'GENERAL_SETTINGS' },
          { kind: 'leaf', label: 'Reference Number Settings', route: '/dashboard/ref-number-settings', permission: 'REF_NUMBER_SETTING' },
          { kind: 'leaf', label: 'Weighbridge Setting', route: '/dashboard/weighbridge-setting', permission: 'WEIGHBRIDGE_SETTING' },
          { kind: 'leaf', label: 'Purchase Config', route: '/dashboard/purchase-config', permission: 'PURCHASE_CONFIG' },
        ],
      },
      {
        kind: 'group',
        label: 'Master',
        children: [
          { kind: 'leaf', label: 'Supplier Master', route: '/dashboard/suppliers', permission: 'SUPPLIER' },
          { kind: 'leaf', label: 'Customer Master', route: '/dashboard/customers', permission: 'CUSTOMER' },
          { kind: 'leaf', label: 'Item Master', route: '/dashboard/items', permission: 'ITEM' },
          { kind: 'leaf', label: 'Discount Master', route: '/dashboard/discounts', permission: 'DISCOUNT' },
          { kind: 'leaf', label: 'Vehicle Master', route: '/dashboard/vehicles', permission: 'VEHICLE' },
          { kind: 'leaf', label: 'Transport Company Master', route: '/dashboard/transport-companies', permission: 'TRANSPORT_COMPANY' },
          { kind: 'leaf', label: 'Supplier PP Config', route: '/dashboard/supplier-pp-configs', permission: 'SUPPLIER_PP_CONFIG' },
          { kind: 'leaf', label: 'Chart of Accounts', route: '/dashboard/chart-of-accounts', permission: 'CHART_OF_ACCOUNTS' },
        ],
      },
    ],
  },
  {
    label: 'User & Role',
    items: [
      { kind: 'leaf', label: 'Role Master', route: '/dashboard/roles', permission: 'ROLE' },
      { kind: 'leaf', label: 'Employee Master', route: '/dashboard/employees', permission: 'EMPLOYEE' },
      { kind: 'leaf', label: 'User Master', route: '/dashboard/users', permission: 'USER' },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        kind: 'group',
        label: 'Transport Operations',
        children: [
          { kind: 'leaf', label: 'Vehicle Gate Entry', route: '/dashboard/gate-entries', permission: 'VEHICLE_GATE_ENTRY' },
          { kind: 'leaf', label: 'First Weighment', route: '/dashboard/first-weighments', permission: 'FIRST_WEIGHMENT' },
          { kind: 'leaf', label: 'Second Weighment', route: '/dashboard/second-weighments', permission: 'SECOND_WEIGHMENT' },
        ],
      },
      {
        kind: 'group',
        label: 'Purchase',
        children: [{ kind: 'leaf', label: 'Goods Receipt Note', route: '/dashboard/grns', permission: 'GOODS_RECEIPT_NOTE' }],
      },
    ],
  },
];

/** Every navigable leaf link, flattened out of the section/group tree - the single source of
 * truth for both the sidebar itself and the header's quick-navigation search. */
export function flattenSidebarLinks(): SidebarLeafItem[] {
  const links: SidebarLeafItem[] = [];
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (item.kind === 'leaf') {
        links.push(item);
      } else {
        links.push(...item.children);
      }
    }
  }
  return links;
}

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  private readonly router = inject(Router);
  private readonly permissionService = inject(PermissionService);

  readonly collapsed = input(false);

  // Leaves tagged with a permission are hidden until the current user holds VIEW on that module;
  // groups/sections left with no visible children are dropped entirely rather than shown empty.
  protected readonly sections = computed<SidebarSection[]>(() => {
    const canSeeLeaf = (leaf: SidebarLeafItem) => !leaf.permission || this.permissionService.can(leaf.permission, 'VIEW');

    return NAV_SECTIONS.map((section) => ({
      label: section.label,
      items: section.items
        .map((item): SidebarLeafItem | SidebarGroupItem | null => {
          if (item.kind === 'leaf') {
            return canSeeLeaf(item) ? item : null;
          }
          const children = item.children.filter(canSeeLeaf);
          return children.length > 0 ? { ...item, children } : null;
        })
        .filter((item): item is SidebarLeafItem | SidebarGroupItem => item !== null),
    })).filter((section) => section.items.length > 0);
  });

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  // Groups containing the active route expand automatically. Once the user manually expands or
  // collapses any group, their choices take over entirely (seeded from whatever was showing at
  // that moment) rather than fighting navigation-driven auto-expand forever.
  private readonly activeGroupLabels = computed(() => {
    const url = this.currentUrl();
    const labels = new Set<string>();
    for (const section of NAV_SECTIONS) {
      for (const item of section.items) {
        if (item.kind === 'group' && item.children.some((child) => url.startsWith(child.route))) {
          labels.add(item.label);
        }
      }
    }
    return labels;
  });

  private readonly manuallyExpandedGroups = signal<Set<string> | null>(null);

  protected isGroup(item: SidebarLeafItem | SidebarGroupItem): item is SidebarGroupItem {
    return item.kind === 'group';
  }

  protected isGroupExpanded(group: SidebarGroupItem): boolean {
    const manual = this.manuallyExpandedGroups();
    return manual ? manual.has(group.label) : this.activeGroupLabels().has(group.label);
  }

  protected toggleGroup(group: SidebarGroupItem): void {
    const next = new Set(this.manuallyExpandedGroups() ?? this.activeGroupLabels());
    if (next.has(group.label)) {
      next.delete(group.label);
    } else {
      next.add(group.label);
    }
    this.manuallyExpandedGroups.set(next);
  }
}
