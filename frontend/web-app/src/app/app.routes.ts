import type { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { permissionGuard } from './core/guards/permission.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: '',
    loadChildren: () => import('./features/authentication/authentication.routes').then((m) => m.authenticationRoutes),
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./core/layout/app-shell/app-shell').then((m) => m.AppShellComponent),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./features/dashboard/pages/dashboard/dashboard').then((m) => m.DashboardPage),
        title: 'Dashboard',
      },
      {
        path: 'organization-setup',
        loadComponent: () =>
          import('./features/organization-setup/pages/organization-setup/organization-setup').then(
            (m) => m.OrganizationSetupPage,
          ),
        title: 'Organization Setup',
      },
      {
        path: 'organizations',
        loadComponent: () =>
          import('./features/organization-setup/pages/organization-list/organization-list').then(
            (m) => m.OrganizationListPage,
          ),
        title: 'Organizations',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ORGANIZATION', action: 'VIEW' } },
      },
      {
        path: 'organizations/view',
        loadComponent: () =>
          import('./features/organization-setup/pages/organization-view/organization-view').then(
            (m) => m.OrganizationViewPage,
          ),
        title: 'Organization Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ORGANIZATION', action: 'VIEW' } },
      },
      {
        path: 'branches',
        loadComponent: () => import('./features/branch-management/pages/branch-list/branch-list').then((m) => m.BranchListPage),
        title: 'Branch Management',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'BRANCH', action: 'VIEW' } },
      },
      {
        path: 'branches/create',
        loadComponent: () => import('./features/branch-management/pages/branch-setup/branch-setup').then((m) => m.BranchSetupPage),
        title: 'Branch Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'BRANCH', action: 'CREATE' } },
      },
      {
        path: 'branches/:branchId/edit',
        loadComponent: () => import('./features/branch-management/pages/branch-setup/branch-setup').then((m) => m.BranchSetupPage),
        title: 'Branch Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'BRANCH', action: 'EDIT' } },
      },
      {
        path: 'branches/:branchId/view',
        loadComponent: () => import('./features/branch-management/pages/branch-view/branch-view').then((m) => m.BranchViewPage),
        title: 'Branch Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'BRANCH', action: 'VIEW' } },
      },
      {
        path: 'general-settings',
        loadComponent: () => import('./features/general-settings/pages/general-settings/general-settings').then((m) => m.GeneralSettingsPage),
        title: 'General Settings',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'GENERAL_SETTINGS', action: 'VIEW' } },
      },
      {
        path: 'ref-number-settings',
        loadComponent: () =>
          import('./features/ref-number-settings/pages/ref-number-setting-list/ref-number-setting-list').then((m) => m.RefNumberSettingListPage),
        title: 'Reference Number Settings',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'REF_NUMBER_SETTING', action: 'VIEW' } },
      },
      {
        path: 'weighbridge-setting',
        loadComponent: () => import('./features/weighbridge-setting/pages/weighbridge-setting/weighbridge-setting').then((m) => m.WeighbridgeSettingPage),
        title: 'Weighbridge Setting',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'WEIGHBRIDGE_SETTING', action: 'VIEW' } },
      },
      {
        path: 'warehouses',
        loadComponent: () =>
          import('./features/warehouse-management/pages/warehouse-list/warehouse-list').then((m) => m.WarehouseListPage),
        title: 'Warehouse Management',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'WAREHOUSE', action: 'VIEW' } },
      },
      {
        path: 'warehouses/create',
        loadComponent: () =>
          import('./features/warehouse-management/pages/warehouse-setup/warehouse-setup').then((m) => m.WarehouseSetupPage),
        title: 'Warehouse Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'WAREHOUSE', action: 'CREATE' } },
      },
      {
        path: 'warehouses/:warehouseId/edit',
        loadComponent: () =>
          import('./features/warehouse-management/pages/warehouse-setup/warehouse-setup').then((m) => m.WarehouseSetupPage),
        title: 'Warehouse Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'WAREHOUSE', action: 'EDIT' } },
      },
      {
        path: 'warehouses/:warehouseId/view',
        loadComponent: () =>
          import('./features/warehouse-management/pages/warehouse-view/warehouse-view').then((m) => m.WarehouseViewPage),
        title: 'Warehouse Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'WAREHOUSE', action: 'VIEW' } },
      },
      {
        path: 'storage-locations',
        loadComponent: () =>
          import('./features/storage-location-management/pages/storage-location-list/storage-location-list').then(
            (m) => m.StorageLocationListPage,
          ),
        title: 'Storage Location Management',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'STORAGE_LOCATION', action: 'VIEW' } },
      },
      {
        path: 'storage-locations/create',
        loadComponent: () =>
          import('./features/storage-location-management/pages/storage-location-setup/storage-location-setup').then(
            (m) => m.StorageLocationSetupPage,
          ),
        title: 'Storage Location Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'STORAGE_LOCATION', action: 'CREATE' } },
      },
      {
        path: 'storage-locations/:storageLocationId/edit',
        loadComponent: () =>
          import('./features/storage-location-management/pages/storage-location-setup/storage-location-setup').then(
            (m) => m.StorageLocationSetupPage,
          ),
        title: 'Storage Location Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'STORAGE_LOCATION', action: 'EDIT' } },
      },
      {
        path: 'storage-locations/:storageLocationId/view',
        loadComponent: () =>
          import('./features/storage-location-management/pages/storage-location-view/storage-location-view').then(
            (m) => m.StorageLocationViewPage,
          ),
        title: 'Storage Location Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'STORAGE_LOCATION', action: 'VIEW' } },
      },
      {
        path: 'suppliers',
        loadComponent: () => import('./features/supplier-management/pages/supplier-list/supplier-list').then((m) => m.SupplierListPage),
        title: 'Supplier Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SUPPLIER', action: 'VIEW' } },
      },
      {
        path: 'suppliers/create',
        loadComponent: () => import('./features/supplier-management/pages/supplier-setup/supplier-setup').then((m) => m.SupplierSetupPage),
        title: 'Supplier Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SUPPLIER', action: 'CREATE' } },
      },
      {
        path: 'suppliers/:supplierId/edit',
        loadComponent: () => import('./features/supplier-management/pages/supplier-setup/supplier-setup').then((m) => m.SupplierSetupPage),
        title: 'Supplier Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SUPPLIER', action: 'EDIT' } },
      },
      {
        path: 'suppliers/:supplierId/view',
        loadComponent: () => import('./features/supplier-management/pages/supplier-view/supplier-view').then((m) => m.SupplierViewPage),
        title: 'Supplier Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SUPPLIER', action: 'VIEW' } },
      },
      {
        path: 'customers',
        loadComponent: () => import('./features/customer-management/pages/customer-list/customer-list').then((m) => m.CustomerListPage),
        title: 'Customer Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'CUSTOMER', action: 'VIEW' } },
      },
      {
        path: 'customers/create',
        loadComponent: () => import('./features/customer-management/pages/customer-setup/customer-setup').then((m) => m.CustomerSetupPage),
        title: 'Customer Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'CUSTOMER', action: 'CREATE' } },
      },
      {
        path: 'customers/:customerId/edit',
        loadComponent: () => import('./features/customer-management/pages/customer-setup/customer-setup').then((m) => m.CustomerSetupPage),
        title: 'Customer Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'CUSTOMER', action: 'EDIT' } },
      },
      {
        path: 'customers/:customerId/view',
        loadComponent: () => import('./features/customer-management/pages/customer-view/customer-view').then((m) => m.CustomerViewPage),
        title: 'Customer Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'CUSTOMER', action: 'VIEW' } },
      },
      {
        path: 'items',
        loadComponent: () => import('./features/item-management/pages/item-list/item-list').then((m) => m.ItemListPage),
        title: 'Item Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ITEM', action: 'VIEW' } },
      },
      {
        path: 'items/create',
        loadComponent: () => import('./features/item-management/pages/item-setup/item-setup').then((m) => m.ItemSetupPage),
        title: 'Item Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ITEM', action: 'CREATE' } },
      },
      {
        path: 'items/:itemId/edit',
        loadComponent: () => import('./features/item-management/pages/item-setup/item-setup').then((m) => m.ItemSetupPage),
        title: 'Item Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ITEM', action: 'EDIT' } },
      },
      {
        path: 'items/:itemId/view',
        loadComponent: () => import('./features/item-management/pages/item-view/item-view').then((m) => m.ItemViewPage),
        title: 'Item Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ITEM', action: 'VIEW' } },
      },
      {
        path: 'discounts',
        loadComponent: () => import('./features/discount-management/pages/discount-list/discount-list').then((m) => m.DiscountListPage),
        title: 'Discount Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'DISCOUNT', action: 'VIEW' } },
      },
      {
        path: 'discounts/create',
        loadComponent: () => import('./features/discount-management/pages/discount-setup/discount-setup').then((m) => m.DiscountSetupPage),
        title: 'Discount Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'DISCOUNT', action: 'CREATE' } },
      },
      {
        path: 'discounts/:discountId/edit',
        loadComponent: () => import('./features/discount-management/pages/discount-setup/discount-setup').then((m) => m.DiscountSetupPage),
        title: 'Discount Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'DISCOUNT', action: 'EDIT' } },
      },
      {
        path: 'discounts/:discountId/view',
        loadComponent: () => import('./features/discount-management/pages/discount-view/discount-view').then((m) => m.DiscountViewPage),
        title: 'Discount Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'DISCOUNT', action: 'VIEW' } },
      },
      {
        path: 'transport-companies',
        loadComponent: () =>
          import('./features/transport-company-management/pages/transport-company-list/transport-company-list').then((m) => m.TransportCompanyListPage),
        title: 'Transport Company Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'TRANSPORT_COMPANY', action: 'VIEW' } },
      },
      {
        path: 'transport-companies/create',
        loadComponent: () =>
          import('./features/transport-company-management/pages/transport-company-setup/transport-company-setup').then(
            (m) => m.TransportCompanySetupPage,
          ),
        title: 'Transport Company Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'TRANSPORT_COMPANY', action: 'CREATE' } },
      },
      {
        path: 'transport-companies/:transportCompanyId/edit',
        loadComponent: () =>
          import('./features/transport-company-management/pages/transport-company-setup/transport-company-setup').then(
            (m) => m.TransportCompanySetupPage,
          ),
        title: 'Transport Company Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'TRANSPORT_COMPANY', action: 'EDIT' } },
      },
      {
        path: 'transport-companies/:transportCompanyId/view',
        loadComponent: () =>
          import('./features/transport-company-management/pages/transport-company-view/transport-company-view').then((m) => m.TransportCompanyViewPage),
        title: 'Transport Company Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'TRANSPORT_COMPANY', action: 'VIEW' } },
      },
      {
        path: 'vehicles',
        loadComponent: () => import('./features/vehicle-management/pages/vehicle-list/vehicle-list').then((m) => m.VehicleListPage),
        title: 'Vehicle Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE', action: 'VIEW' } },
      },
      {
        path: 'vehicles/create',
        loadComponent: () => import('./features/vehicle-management/pages/vehicle-setup/vehicle-setup').then((m) => m.VehicleSetupPage),
        title: 'Vehicle Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE', action: 'CREATE' } },
      },
      {
        path: 'vehicles/:vehicleId/edit',
        loadComponent: () => import('./features/vehicle-management/pages/vehicle-setup/vehicle-setup').then((m) => m.VehicleSetupPage),
        title: 'Vehicle Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE', action: 'EDIT' } },
      },
      {
        path: 'vehicles/:vehicleId/view',
        loadComponent: () => import('./features/vehicle-management/pages/vehicle-view/vehicle-view').then((m) => m.VehicleViewPage),
        title: 'Vehicle Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE', action: 'VIEW' } },
      },
      {
        path: 'gate-entries',
        loadComponent: () => import('./features/gate-entry/pages/gate-entry-list/gate-entry-list').then((m) => m.GateEntryListPage),
        title: 'Vehicle Gate Entry',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE_GATE_ENTRY', action: 'VIEW' } },
      },
      {
        path: 'gate-entries/create',
        loadComponent: () => import('./features/gate-entry/pages/gate-entry-setup/gate-entry-setup').then((m) => m.GateEntrySetupPage),
        title: 'Gate Entry Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE_GATE_ENTRY', action: 'CREATE' } },
      },
      {
        path: 'gate-entries/:gateEntryId/edit',
        loadComponent: () => import('./features/gate-entry/pages/gate-entry-setup/gate-entry-setup').then((m) => m.GateEntrySetupPage),
        title: 'Gate Entry Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE_GATE_ENTRY', action: 'EDIT' } },
      },
      {
        path: 'gate-entries/:gateEntryId/view',
        loadComponent: () => import('./features/gate-entry/pages/gate-entry-view/gate-entry-view').then((m) => m.GateEntryViewPage),
        title: 'Gate Entry Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'VEHICLE_GATE_ENTRY', action: 'VIEW' } },
      },
      {
        path: 'first-weighments',
        loadComponent: () => import('./features/first-weighment/pages/first-weighment-list/first-weighment-list').then((m) => m.FirstWeighmentListPage),
        title: 'First Weighment',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'FIRST_WEIGHMENT', action: 'VIEW' } },
      },
      {
        path: 'first-weighments/new',
        loadComponent: () => import('./features/first-weighment/pages/first-weighment-new/first-weighment-new').then((m) => m.FirstWeighmentNewPage),
        title: 'First Weighment',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'FIRST_WEIGHMENT', action: 'CREATE' } },
      },
      {
        path: 'first-weighments/:id/view',
        loadComponent: () => import('./features/first-weighment/pages/first-weighment-view/first-weighment-view').then((m) => m.FirstWeighmentViewPage),
        title: 'First Weighment Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'FIRST_WEIGHMENT', action: 'VIEW' } },
      },
      {
        path: 'first-weighments/:id/edit',
        loadComponent: () => import('./features/first-weighment/pages/first-weighment-edit/first-weighment-edit').then((m) => m.FirstWeighmentEditPage),
        title: 'Edit First Weighment',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'FIRST_WEIGHMENT', action: 'EDIT' } },
      },
      {
        path: 'second-weighments',
        loadComponent: () => import('./features/second-weighment/pages/second-weighment-list/second-weighment-list').then((m) => m.SecondWeighmentListPage),
        title: 'Second Weighment',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SECOND_WEIGHMENT', action: 'VIEW' } },
      },
      {
        path: 'second-weighments/new',
        loadComponent: () => import('./features/second-weighment/pages/second-weighment-new/second-weighment-new').then((m) => m.SecondWeighmentNewPage),
        title: 'Second Weighment',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SECOND_WEIGHMENT', action: 'CREATE' } },
      },
      {
        path: 'second-weighments/:id/view',
        loadComponent: () =>
          import('./features/second-weighment/pages/second-weighment-view/second-weighment-view').then((m) => m.SecondWeighmentViewPage),
        title: 'Second Weighment Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SECOND_WEIGHMENT', action: 'VIEW' } },
      },
      {
        path: 'second-weighments/:id/edit',
        loadComponent: () =>
          import('./features/second-weighment/pages/second-weighment-edit/second-weighment-edit').then((m) => m.SecondWeighmentEditPage),
        title: 'Edit Second Weighment',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'SECOND_WEIGHMENT', action: 'EDIT' } },
      },
      {
        path: 'roles',
        loadComponent: () => import('./features/role-management/pages/role-list/role-list').then((m) => m.RoleListPage),
        title: 'Role Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ROLE', action: 'VIEW' } },
      },
      {
        path: 'roles/create',
        loadComponent: () => import('./features/role-management/pages/role-setup/role-setup').then((m) => m.RoleSetupPage),
        title: 'Role Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ROLE', action: 'CREATE' } },
      },
      {
        path: 'roles/:roleId/edit',
        loadComponent: () => import('./features/role-management/pages/role-setup/role-setup').then((m) => m.RoleSetupPage),
        title: 'Role Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ROLE', action: 'EDIT' } },
      },
      {
        path: 'roles/:roleId/view',
        loadComponent: () => import('./features/role-management/pages/role-view/role-view').then((m) => m.RoleViewPage),
        title: 'Role Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'ROLE', action: 'VIEW' } },
      },
      {
        path: 'employees',
        loadComponent: () => import('./features/employee-management/pages/employee-list/employee-list').then((m) => m.EmployeeListPage),
        title: 'Employee Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'EMPLOYEE', action: 'VIEW' } },
      },
      {
        path: 'employees/create',
        loadComponent: () => import('./features/employee-management/pages/employee-setup/employee-setup').then((m) => m.EmployeeSetupPage),
        title: 'Employee Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'EMPLOYEE', action: 'CREATE' } },
      },
      {
        path: 'employees/:employeeId/edit',
        loadComponent: () => import('./features/employee-management/pages/employee-setup/employee-setup').then((m) => m.EmployeeSetupPage),
        title: 'Employee Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'EMPLOYEE', action: 'EDIT' } },
      },
      {
        path: 'employees/:employeeId/view',
        loadComponent: () => import('./features/employee-management/pages/employee-view/employee-view').then((m) => m.EmployeeViewPage),
        title: 'Employee Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'EMPLOYEE', action: 'VIEW' } },
      },
      {
        path: 'users',
        loadComponent: () => import('./features/user-management/pages/user-list/user-list').then((m) => m.UserListPage),
        title: 'User Master',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'USER', action: 'VIEW' } },
      },
      {
        path: 'users/create',
        loadComponent: () => import('./features/user-management/pages/user-setup/user-setup').then((m) => m.UserSetupPage),
        title: 'User Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'USER', action: 'CREATE' } },
      },
      {
        path: 'users/:userId/edit',
        loadComponent: () => import('./features/user-management/pages/user-setup/user-setup').then((m) => m.UserSetupPage),
        title: 'User Setup',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'USER', action: 'EDIT' } },
      },
      {
        path: 'users/:userId/view',
        loadComponent: () => import('./features/user-management/pages/user-view/user-view').then((m) => m.UserViewPage),
        title: 'User Details',
        canActivate: [permissionGuard],
        data: { requiredPermission: { module: 'USER', action: 'VIEW' } },
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
