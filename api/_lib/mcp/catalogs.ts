import {
  APP_ICON_IDS,
  COMMON_EMOJIS,
  DEFAULT_CATEGORY_EMOJI,
  DEFAULT_CATEGORY_ICON,
  GOAL_PALETTES,
  SUPPORTED_CURRENCIES,
} from '../catalogs.js';

export const FINANCE_CATALOGS = {
  catalog_version: '2.0',
  icons: APP_ICON_IDS,
  emojis: COMMON_EMOJIS,
  goal_palettes: GOAL_PALETTES,
  categories: Object.entries(DEFAULT_CATEGORY_EMOJI).map(([name, emoji]) => ({
    name,
    emoji,
    icon: DEFAULT_CATEGORY_ICON[name] ?? 'sparkles',
  })),
  currencies: SUPPORTED_CURRENCIES,
  account_types: ['bank', 'cash', 'other'],
  transaction_types: ['income', 'expense', 'saving', 'transfer'],
  fixed_item_types: ['income_fixed', 'expense_fixed', 'expense_variable', 'saving_fixed'],
  frequencies: [
    'monthly',
    'biweekly',
    'weekly',
    'yearly',
    'one_time',
    'bimonthly',
    'quarterly',
    'fourmonthly',
    'biannual',
  ],
  priorities: ['low', 'medium', 'high'],
  payment_methods: ['cash', 'transfer', 'card', 'other'],
  payment_methods_by_account_type: {
    cash: ['cash'],
    bank: ['card', 'transfer'],
    other: ['card', 'transfer', 'other'],
  },
  external_payee: {
    allowed_keys: ['name', 'bank', 'clabe'],
    clabe_format: '4 últimos dígitos u 18 dígitos',
    requires_payment_method: 'transfer',
  },
  limits: {
    max_transaction_window_days: 365,
    max_transactions_per_call: 50,
    goal_folder_max_depth: 20,
    goal_description_max_length: 2000,
    account_clabe_digits: 18,
  },
  trash: {
    recoverable_days: 30,
    entity_types: ['transaction', 'fixed_item', 'goal', 'goal_folder', 'debt', 'debt_payment'],
    blocked_entities: ['account', 'scheduled_transaction'],
  },
} as const;
