-- Database-driven feature-highlight chips shown on the login page's brand panel. The `code`
-- field selects which icon the frontend renders (a small fixed icon set, since SVG path data has
-- no sane place to live here) - only `label`, order and which codes are present are configurable.
INSERT INTO application_settings (setting_group, setting_key, setting_value, data_type, description) VALUES
    ('APPLICATION', 'LOGIN_FEATURE_CARDS', '[
        {"code":"PRODUCTION_MANAGEMENT","label":"Production Management"},
        {"code":"DISPATCH_LOGISTICS","label":"Dispatch & Logistics"},
        {"code":"INVENTORY_CONTROL","label":"Inventory Control"},
        {"code":"SALES_BILLING","label":"Sales & Billing"},
        {"code":"PURCHASE_PROCUREMENT","label":"Purchase & Procurement"},
        {"code":"FLEET_EQUIPMENT","label":"Fleet & Equipment"},
        {"code":"FINANCE_ACCOUNTS","label":"Finance & Accounts"},
        {"code":"REPORTS_ANALYTICS","label":"Reports & Analytics"}
    ]', 'JSON', 'Ordered feature-highlight chips shown on the login page brand panel. Remove an entry to hide it; add one (with a code the frontend recognizes) to show a new one - no code deployment required.')
ON CONFLICT (setting_key) DO NOTHING;
