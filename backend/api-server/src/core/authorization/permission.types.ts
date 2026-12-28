/** Every module code seeded into the `permissions` registry (database/migrations/049, 051). */
export type ModuleCode =
  | 'ORGANIZATION'
  | 'BRANCH'
  | 'WAREHOUSE'
  | 'STORAGE_LOCATION'
  | 'SUPPLIER'
  | 'CUSTOMER'
  | 'ITEM'
  | 'DISCOUNT'
  | 'TRANSPORT_COMPANY'
  | 'VEHICLE'
  | 'ROLE'
  | 'EMPLOYEE'
  | 'USER'
  | 'GENERAL_SETTINGS'
  | 'REF_NUMBER_SETTING'
  | 'VEHICLE_GATE_ENTRY'
  | 'FIRST_WEIGHMENT'
  | 'SECOND_WEIGHMENT'
  | 'WEIGHBRIDGE_SETTING'
  | 'GOODS_RECEIPT_NOTE'
  | 'SUPPLIER_PP_CONFIG'
  | 'PURCHASE_CONFIG'
  | 'PURCHASE_INVOICE'
  | 'CHART_OF_ACCOUNTS';

/** Every action code seeded into the `permissions` registry. */
export type ActionCode = 'VIEW' | 'CREATE' | 'EDIT' | 'STATUS_TOGGLE';
