import { z } from 'zod';
import {
  isSafeExternalHttpsUrl,
  isSafeImageSource,
  normalizeSafePurchaseUrl,
} from '../url-safety.js';

const uuidString = z.string().uuid();
const isoDateTimeString = z
  .string()
  .trim()
  .min(8)
  .max(40)
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Fecha ISO 8601 inválida (ej. 2026-11-15T12:00:00Z o 2026-11-15).',
  });
const positiveAmount = z.number().finite().positive().max(1_000_000_000);
const nonNegativeAmount = z.number().finite().min(0).max(1_000_000_000);
const idempotencyKeySchema = z
  .string()
  .trim()
  .min(4)
  .max(128)
  .optional()
  .describe('Clave idempotente opcional para evitar duplicados ante reintentos.');

const currencySchema = z
  .enum(['MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN', 'BRL'])
  .describe('Moneda ISO 4217 soportada por Finance Pal.');

export const accountTypeSchema = z
  .enum(['bank', 'cash', 'credit_card', 'investment', 'other'])
  .describe('Tipo de cuenta: bank, cash, credit_card, investment u other.');

const paymentMethodSchema = z
  .enum(['cash', 'transfer', 'card', 'other'])
  .describe('Método de pago. Efectivo solo acepta "cash"; banco acepta "card" o "transfer".');

const prioritySchema = z.enum(['low', 'medium', 'high']);
const frequencySchema = z.enum([
  'monthly',
  'biweekly',
  'weekly',
  'yearly',
  'one_time',
  'bimonthly',
  'quarterly',
  'fourmonthly',
  'biannual',
]);

const iconRefSchema = z
  .discriminatedUnion('kind', [
    z
      .object({
        kind: z.literal('icon'),
        value: z.string().trim().min(1).max(40),
      })
      .strict(),
    z
      .object({
        kind: z.literal('emoji'),
        value: z.string().min(1).max(16),
      })
      .strict(),
    z
      .object({
        kind: z.literal('image'),
        value: z
          .string()
          .min(1)
          .max(200_000)
          .refine(isSafeImageSource, {
            message: 'La imagen debe ser un data URL raster seguro o una URL HTTPS pública.',
          }),
      })
      .strict(),
  ])
  .describe('Icono visual: AppIconId, emoji o imagen (data URL raster o URL HTTPS pública).');

const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isSafeExternalHttpsUrl, {
    message: 'La URL de imagen debe ser HTTPS pública (sin localhost, IPs privadas ni credenciales).',
  });

const purchaseUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => normalizeSafePurchaseUrl(value) !== undefined, {
    message: 'La URL de compra no es segura o no es http(s) pública.',
  });

const compactDigits = (raw: string): string => raw.replace(/[\s-]+/g, '').trim();

const accountClabeSchema = z
  .string()
  .trim()
  .min(18)
  .max(30)
  .refine((value) => /^\d{18}$/.test(compactDigits(value)), {
    message: 'La CLABE de la cuenta debe tener exactamente 18 dígitos.',
  });

const externalPayeeSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional().describe('Nombre del destinatario externo.'),
    bank: z.string().trim().min(1).max(100).optional().describe('Banco del destinatario externo.'),
    clabe: z
      .string()
      .trim()
      .min(4)
      .max(30)
      .refine((value) => /^(\d{4}|\d{18})$/.test(compactDigits(value)), {
        message: 'La CLABE externa debe tener 4 últimos dígitos u 18 dígitos.',
      })
      .optional()
      .describe('4 últimos dígitos o CLABE interbancaria de 18 dígitos.'),
  })
  .strict()
  .refine(
    (value) => Object.values(value).some((entry) => typeof entry === 'string' && entry.trim().length > 0),
    { message: 'external_payee requiere al menos name, bank o clabe.' },
  )
  .describe('Datos de una transferencia externa. Solo se permiten con payment_method="transfer".');

const denominationSchema = z
  .object({
    value: z.number().finite().positive().max(1_000_000),
    count: z.number().int().min(0).max(10_000),
    kind: z.enum(['bill', 'coin']).optional(),
  })
  .strict();

const denominationsSchema = z
  .array(denominationSchema)
  .max(50)
  .describe('Desglose de billetes y monedas. Solo para cuentas type="cash".');

export const creditCardMetaSchema = z
  .object({
    creditLimit: z
      .number()
      .finite()
      .positive()
      .max(1_000_000_000_000)
      .describe('Límite de crédito de la tarjeta (mayor a 0).'),
    cutDay: z.number().int().min(1).max(31).describe('Día de corte (1-31).'),
    dueDay: z.number().int().min(1).max(31).describe('Día límite de pago (1-31).'),
    last4: z
      .string()
      .regex(/^\d{4}$/, 'last4 debe contener exactamente 4 dígitos.')
      .optional()
      .describe('Últimos 4 dígitos de la tarjeta (nunca PAN completo).'),
  })
  .strict()
  .describe('Metadatos de tarjeta de crédito. Prohibido PAN/CVV o datos sensibles.');

export const investmentMetaSchema = z
  .object({
    annualRatePct: z
      .number()
      .finite()
      .min(0)
      .max(100)
      .describe('Tasa anual porcentual (0-100).'),
    liquidity: z.enum(['instant', 'term']).describe('Disponibilidad: instant o term.'),
    compounding: z
      .enum(['daily', 'monthly', 'at_maturity'])
      .describe('Capitalización: daily, monthly o at_maturity.'),
    maturityDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'maturityDate debe tener formato YYYY-MM-DD.')
      .optional()
      .describe('Fecha de vencimiento opcional (YYYY-MM-DD).'),
    lastYieldCreditedAt: isoDateTimeString
      .optional()
      .describe('Última fecha ISO de rendimiento acreditado.'),
  })
  .strict()
  .describe('Metadatos de cuenta de inversión (tasa, liquidez y capitalización).');

export const installmentMetaSchema = z
  .object({
    months: z.number().int().min(2).max(60).describe('Número de meses del plan MSI (2-60).'),
    totalAmount: z
      .number()
      .finite()
      .positive()
      .max(1_000_000_000_000)
      .describe('Monto total original de la compra.'),
    alreadyPaidCount: z
      .number()
      .int()
      .min(0)
      .max(59)
      .optional()
      .describe('Cuotas ya pagadas antes del primer corte registrado.'),
    firstBillingMonth: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'firstBillingMonth debe tener formato YYYY-MM.')
      .describe('Primer mes de cobro de la cuota (YYYY-MM).'),
    settledEarlyAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'settledEarlyAt debe tener formato YYYY-MM-DD.')
      .optional()
      .describe('Fecha opcional de liquidación anticipada (YYYY-MM-DD).'),
  })
  .strict()
  .refine((value) => (value.alreadyPaidCount ?? 0) < value.months, {
    message: 'alreadyPaidCount debe ser menor que months.',
    path: ['alreadyPaidCount'],
  })
  .describe('Plan de meses sin intereses (MSI).');

function assertExternalPayeeRequiresTransfer(
  data: { external_payee?: unknown; payment_method?: string },
  ctx: z.RefinementCtx,
): void {
  if (data.external_payee !== undefined && data.external_payee !== null && data.payment_method !== 'transfer') {
    ctx.addIssue({
      code: 'custom',
      message: 'external_payee solo se permite cuando payment_method="transfer".',
      path: ['external_payee'],
    });
  }
}

function assertCashMetadata(
  data: {
    type?: string;
    bank?: string | null;
    clabe?: string | null;
    holder_name?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  if (data.type && data.type !== 'bank') {
    if (data.bank !== undefined && data.bank !== null) {
      ctx.addIssue({
        code: 'custom',
        message: 'bank solo se permite en cuentas type="bank".',
        path: ['bank'],
      });
    }
    if (data.clabe !== undefined && data.clabe !== null) {
      ctx.addIssue({
        code: 'custom',
        message: 'clabe solo se permite en cuentas type="bank".',
        path: ['clabe'],
      });
    }
    if (data.holder_name !== undefined && data.holder_name !== null) {
      ctx.addIssue({
        code: 'custom',
        message: 'holder_name solo se permite en cuentas type="bank".',
        path: ['holder_name'],
      });
    }
  }
}

function assertAccountMetadataTypes(
  data: {
    type?: string;
    credit_card_meta?: unknown;
    investment_meta?: unknown;
  },
  ctx: z.RefinementCtx,
): void {
  if (
    data.credit_card_meta !== undefined &&
    data.credit_card_meta !== null &&
    data.type !== undefined &&
    data.type !== 'credit_card'
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'credit_card_meta solo se permite en cuentas type="credit_card".',
      path: ['credit_card_meta'],
    });
  }
  if (
    data.investment_meta !== undefined &&
    data.investment_meta !== null &&
    data.type !== undefined &&
    data.type !== 'investment'
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'investment_meta solo se permite en cuentas type="investment".',
      path: ['investment_meta'],
    });
  }
}

export const getFinancialOverviewSchema = z
  .object({
    year: z.number().int().min(2000).max(2100).optional().describe('Año calendario (ej. 2026). Por defecto el actual.'),
    month: z
      .number()
      .int()
      .min(1)
      .max(12)
      .optional()
      .describe('Mes calendario 1-12 (ej. 11 para noviembre). Por defecto el actual.'),
  })
  .strict();

export const listAccountsSchema = z.object({}).strict();

export const listTransactionsSchema = z
  .object({
    start_date: isoDateTimeString.optional().describe('Inicio del rango. La ventana máxima es de 365 días.'),
    end_date: isoDateTimeString.optional().describe('Fin del rango en ISO 8601.'),
    type: z.enum(['income', 'expense', 'saving', 'transfer']).optional().describe('Tipo de movimiento.'),
    category: z.string().trim().min(1).max(60).optional().describe('Categoría exacta del movimiento.'),
    account_id: uuidString.optional().describe('Filtrar por UUID de cuenta origen.'),
    search: z.string().trim().min(1).max(80).optional().describe('Búsqueda parcial por concepto.'),
    payment_method: paymentMethodSchema.optional(),
    limit: z.number().int().min(1).max(50).optional().describe('Cantidad máxima (1-50, por defecto 25).'),
    offset: z.number().int().min(0).max(5000).optional().describe('Desplazamiento para paginación.'),
  })
  .strict();

export const getSpendingByCategorySchema = z
  .object({
    start_date: isoDateTimeString.optional().describe('Inicio del rango. La ventana máxima es de 365 días.'),
    end_date: isoDateTimeString.optional().describe('Fin del rango en ISO 8601.'),
  })
  .strict();

export const listFixedItemsSchema = z
  .object({
    active_only: z
      .boolean()
      .optional()
      .describe('Si true, devuelve solo fijos activos. Por defecto false (incluye pausados).'),
  })
  .strict();

export const listGoalsSchema = z.object({}).strict();
export const listGoalFoldersSchema = z.object({}).strict();
export const listDebtsSchema = z.object({}).strict();
export const listTrashSchema = z.object({}).strict();
export const getCatalogsSchema = z.object({}).strict();

export const getBudget602020StatusSchema = z
  .object({
    year: z.number().int().min(2000).max(2100).optional().describe('Año calendario.'),
    month: z.number().int().min(1).max(12).optional().describe('Mes calendario 1-12.'),
  })
  .strict();

export const createAccountSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    name: z.string().trim().min(1).max(100).describe('Nombre visible de la cuenta.'),
    type: accountTypeSchema,
    currency: currencySchema.optional(),
    initial_balance: z
      .number()
      .finite()
      .min(-1_000_000_000)
      .max(1_000_000_000)
      .optional()
      .describe('Saldo inicial de la cuenta (por defecto 0).'),
    bank: z.string().trim().min(1).max(100).optional().describe('Banco o institución (solo type="bank").'),
    clabe: accountClabeSchema.optional().describe('CLABE interbancaria de 18 dígitos (solo type="bank").'),
    holder_name: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe('Titular de la cuenta (solo type="bank").'),
    denominations: denominationsSchema.optional(),
    credit_card_meta: creditCardMetaSchema
      .optional()
      .describe('Metadatos de tarjeta (solo type="credit_card").'),
    investment_meta: investmentMetaSchema
      .optional()
      .describe('Metadatos de inversión (solo type="investment").'),
  })
  .strict()
  .superRefine((data, ctx) => {
    assertCashMetadata(data, ctx);
    assertAccountMetadataTypes(data, ctx);
    if (data.type !== 'cash' && data.denominations !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'denominations solo se permite en cuentas type="cash".',
        path: ['denominations'],
      });
    }
  });

export const updateAccountSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    account_id: uuidString.describe('UUID de la cuenta existente.'),
    name: z.string().trim().min(1).max(100).optional(),
    type: accountTypeSchema.optional(),
    currency: currencySchema.optional(),
    initial_balance: z.number().finite().min(-1_000_000_000).max(1_000_000_000).optional(),
    bank: z.string().trim().min(1).max(100).nullable().optional().describe('null limpia el banco.'),
    clabe: accountClabeSchema.nullable().optional().describe('null limpia la CLABE.'),
    holder_name: z.string().trim().min(1).max(100).nullable().optional().describe('null limpia el titular.'),
    denominations: denominationsSchema.nullable().optional().describe('null limpia el desglose de efectivo.'),
    credit_card_meta: creditCardMetaSchema
      .nullable()
      .optional()
      .describe('Metadatos de tarjeta (solo type="credit_card"); null los limpia.'),
    investment_meta: investmentMetaSchema
      .nullable()
      .optional()
      .describe('Metadatos de inversión (solo type="investment"); null los limpia.'),
  })
  .strict()
  .superRefine((data, ctx) => {
    assertCashMetadata(data, ctx);
    assertAccountMetadataTypes(data, ctx);
  });

export const goalAccountReleaseSchema = z
  .object({
    accountId: uuidString,
    cents: z.number().int().positive().max(1_000_000_000_000_00),
  })
  .strict();

export const goalSpendMetaSchema = z
  .object({
    goalId: uuidString.describe('UUID de la meta cumplida que financia el gasto.'),
    fundedCents: z.number().int().min(0).max(1_000_000_000_000_00),
    accountReleases: z.array(goalAccountReleaseSchema).max(50),
    countInBudget: z.boolean().optional(),
    linkedCardPaymentTxId: uuidString.optional(),
  })
  .strict()
  .describe('Metadatos contables de un gasto cubierto con el ahorro de una meta.');

export const spendGoalSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    goal_id: uuidString.describe('UUID de la meta de ahorro cumplida.'),
    concept: z.string().trim().min(1).max(140).describe('Concepto del gasto.'),
    amount: positiveAmount.describe('Monto total del gasto.'),
    category: z.string().trim().min(1).max(60).optional().describe('Categoría real del gasto (ej. Viajes, Compras).'),
    date: isoDateTimeString.optional(),
    account_id: uuidString.optional().describe('UUID de la cuenta con la que pagaste.'),
    payment_method: paymentMethodSchema.optional(),
    note: z.string().trim().max(500).nullable().optional(),
    count_in_budget: z.boolean().optional().describe('false por defecto: no consume presupuestos mensuales.'),
    finalize_after: z.boolean().optional().describe('true para marcar la meta como finalizada tras esta compra.'),
    installments: installmentMetaSchema.optional(),
  })
  .strict();

export const finalizeGoalSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    goal_id: uuidString.describe('UUID de la meta a finalizar.'),
    surplus_action: z
      .enum(['none', 'return_to_account', 'transfer_to_goal'])
      .describe('Qué hacer con el sobrante: none, return_to_account o transfer_to_goal.'),
    surplus_account_id: uuidString.optional().describe('Cuenta destino si surplus_action=return_to_account.'),
    target_goal_id: uuidString.optional().describe('Meta destino si surplus_action=transfer_to_goal.'),
    date: isoDateTimeString.optional(),
  })
  .strict();

export const createTransactionSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    type: z.enum(['income', 'expense', 'saving', 'transfer']).describe('Tipo de movimiento.'),
    category: z.string().trim().min(1).max(60).describe('Categoría del movimiento (ej. Alimentación, Salario).'),
    concept: z.string().trim().min(1).max(140).describe('Concepto corto del movimiento.'),
    amount: positiveAmount.describe('Monto positivo mayor a 0.'),
    date: isoDateTimeString.optional().describe('Fecha del movimiento en ISO 8601. Por defecto ahora.'),
    account_id: uuidString.optional().describe('UUID de la cuenta asociada.'),
    transfer_to_account_id: uuidString
      .optional()
      .describe('UUID de cuenta destino (obligatorio y distinto a account_id cuando type=transfer).'),
    payment_method: paymentMethodSchema.optional(),
    note: z.string().trim().max(500).nullable().optional().describe('Nota adicional opcional.'),
    icon: iconRefSchema.optional(),
    external_payee: externalPayeeSchema.optional().nullable(),
    installments: installmentMetaSchema
      .optional()
      .describe('Plan MSI (solo type="expense").'),
    is_yield: z.boolean().optional().describe('Marca el movimiento como rendimiento de inversión.'),
    goal_meta: goalSpendMetaSchema.optional().describe('Vinculación contable con una meta cumplida.'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.installments !== undefined && data.type !== 'expense') {
      ctx.addIssue({
        code: 'custom',
        message: 'installments solo se permite en movimientos type="expense".',
        path: ['installments'],
      });
    }
    if (data.type === 'transfer' && data.external_payee) {
      ctx.addIssue({
        code: 'custom',
        message: 'Las transferencias internas no aceptan external_payee; usa transfer_to_account_id.',
        path: ['external_payee'],
      });
    }
    assertExternalPayeeRequiresTransfer(data, ctx);
  });

export const updateTransactionSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    transaction_id: uuidString.describe('UUID del movimiento existente (no programado).'),
    type: z.enum(['income', 'expense', 'saving', 'transfer']).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    concept: z.string().trim().min(1).max(140).optional(),
    amount: positiveAmount.optional(),
    date: isoDateTimeString.optional(),
    note: z.string().trim().max(500).nullable().optional().describe('null limpia la nota.'),
    payment_method: paymentMethodSchema.optional(),
    account_id: uuidString.optional(),
    transfer_to_account_id: uuidString.optional(),
    icon: iconRefSchema.nullable().optional().describe('null limpia el icono.'),
    external_payee: externalPayeeSchema.nullable().optional().describe('null limpia el destinatario externo.'),
    installments: installmentMetaSchema
      .nullable()
      .optional()
      .describe('Plan MSI (solo type="expense"); null limpia el plan.'),
    is_yield: z.boolean().optional().describe('Marca el movimiento como rendimiento de inversión.'),
    goal_meta: goalSpendMetaSchema
      .nullable()
      .optional()
      .describe('Vinculación contable con una meta cumplida; null la limpia.'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.installments !== undefined &&
      data.installments !== null &&
      data.type !== undefined &&
      data.type !== 'expense'
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'installments solo se permite en movimientos type="expense".',
        path: ['installments'],
      });
    }
    if (data.type === 'transfer' && data.external_payee) {
      ctx.addIssue({
        code: 'custom',
        message: 'Las transferencias internas no aceptan external_payee; usa transfer_to_account_id.',
        path: ['external_payee'],
      });
    }
    if (
      data.payment_method !== undefined &&
      data.external_payee !== undefined &&
      data.external_payee !== null &&
      data.payment_method !== 'transfer'
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'external_payee solo se permite cuando payment_method="transfer".',
        path: ['external_payee'],
      });
    }
  });

export const toggleFixedItemSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    fixed_item_id: uuidString.describe('UUID del gasto o ingreso fijo.'),
    active: z.boolean().optional().describe('Si se especifica, fija active; si se omite, alterna el estado.'),
  })
  .strict();

export const createFixedItemSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    type: z
      .enum(['income_fixed', 'expense_fixed', 'expense_variable', 'saving_fixed'])
      .describe('Tipo de elemento fijo.'),
    category: z.string().trim().min(1).max(60).describe('Categoría.'),
    concept: z.string().trim().min(1).max(140).describe('Concepto del elemento fijo.'),
    amount: positiveAmount.describe('Monto por ocurrencia.'),
    frequency: frequencySchema.describe('Frecuencia de recurrencia.'),
    priority: prioritySchema.optional().describe('Prioridad (por defecto medium).'),
    start_date: isoDateTimeString.optional(),
    end_date: isoDateTimeString.optional(),
    pay_day: z.number().int().min(1).max(31).optional().describe('Día del mes (1-31).'),
    pay_week_day: z.number().int().min(0).max(6).optional().describe('Día de la semana (0=domingo..6=sábado).'),
    payment_method: paymentMethodSchema.optional(),
    account_id: uuidString.optional(),
    note: z.string().trim().max(500).nullable().optional(),
    icon: iconRefSchema.optional(),
    active: z.boolean().optional().describe('Estado activo (por defecto true).'),
  })
  .strict();

export const updateFixedItemSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    fixed_item_id: uuidString.describe('UUID del gasto o ingreso fijo.'),
    type: z.enum(['income_fixed', 'expense_fixed', 'expense_variable', 'saving_fixed']).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    concept: z.string().trim().min(1).max(140).optional(),
    amount: positiveAmount.optional(),
    frequency: frequencySchema.optional(),
    priority: prioritySchema.optional(),
    start_date: isoDateTimeString.optional(),
    end_date: isoDateTimeString.optional(),
    pay_day: z.number().int().min(1).max(31).nullable().optional().describe('null limpia el día del mes.'),
    pay_week_day: z.number().int().min(0).max(6).nullable().optional().describe('null limpia el día de la semana.'),
    payment_method: paymentMethodSchema.optional(),
    account_id: uuidString.nullable().optional().describe('null desvincula la cuenta.'),
    note: z.string().trim().max(500).nullable().optional().describe('null limpia la nota.'),
    icon: iconRefSchema.nullable().optional().describe('null limpia el icono.'),
    active: z.boolean().optional(),
  })
  .strict();

export const contributeGoalSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    goal_id: uuidString.describe('UUID de la meta de ahorro.'),
    amount: z
      .number()
      .finite()
      .min(-1_000_000_000)
      .max(1_000_000_000)
      .refine((value) => value !== 0, { message: 'El monto debe ser distinto de cero.' })
      .describe('Monto de la aportación (positivo) o retiro (negativo).'),
    date: isoDateTimeString.optional(),
    account_id: uuidString.optional().describe('UUID de la cuenta desde donde se aparta el ahorro.'),
    note: z.string().trim().max(500).nullable().optional().describe('Nota opcional del movimiento de aporte.'),
  })
  .strict();

export const recordDebtPaymentSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    debt_id: uuidString.describe('UUID de la deuda existente.'),
    amount: positiveAmount.describe('Monto del abono o pago.'),
    date: isoDateTimeString.optional(),
    account_id: uuidString.optional().describe('UUID de la cuenta receptora/emisora del pago.'),
    payment_method: paymentMethodSchema.optional(),
    note: z.string().trim().max(500).nullable().optional(),
    transfer_to_account_id: uuidString
      .optional()
      .describe('UUID de la cuenta interna destino/corigen para transferencias internas.'),
    external_payee: externalPayeeSchema.optional().nullable(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.external_payee && data.transfer_to_account_id) {
      ctx.addIssue({
        code: 'custom',
        message: 'Usa external_payee o transfer_to_account_id, no ambos.',
        path: ['external_payee'],
      });
    }
    assertExternalPayeeRequiresTransfer(data, ctx);
  });

export const updateDebtPaymentSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    payment_id: uuidString.describe('UUID del abono existente.'),
    amount: positiveAmount.optional(),
    date: isoDateTimeString.optional(),
    account_id: uuidString.optional(),
    payment_method: paymentMethodSchema.optional(),
    note: z.string().trim().max(500).nullable().optional().describe('null limpia la nota.'),
    transfer_to_account_id: uuidString.nullable().optional().describe('null desvincula la cuenta interna.'),
    external_payee: externalPayeeSchema.nullable().optional().describe('null limpia el destinatario externo.'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.external_payee && data.transfer_to_account_id) {
      ctx.addIssue({
        code: 'custom',
        message: 'Usa external_payee o transfer_to_account_id, no ambos.',
        path: ['external_payee'],
      });
    }
    if (
      data.payment_method !== undefined &&
      data.external_payee !== undefined &&
      data.external_payee !== null &&
      data.payment_method !== 'transfer'
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'external_payee solo se permite cuando payment_method="transfer".',
        path: ['external_payee'],
      });
    }
  });

export const createGoalSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    name: z.string().trim().min(1).max(100).describe('Nombre de la meta.'),
    description: z.string().trim().max(2000).nullable().optional().describe('Descripción o notas de la meta.'),
    target: positiveAmount.describe('Monto objetivo total.'),
    saved: nonNegativeAmount.optional().describe('Ahorro inicial (por defecto 0).'),
    deadline: isoDateTimeString.nullable().optional().describe('Fecha límite objetivo opcional.'),
    pinned: z.boolean().optional().describe('Fijar en el panel principal (desfija cualquier otra meta).'),
    color: z.string().trim().max(50).optional().describe('Paleta o color identificador.'),
    emoji: z.string().trim().max(16).optional().describe('Emoji identificador.'),
    icon: iconRefSchema.optional(),
    image_url: imageUrlSchema.optional().describe('Atajo para icon={kind:"image", value:image_url}.'),
    purchase_url: purchaseUrlSchema.nullable().optional().describe('Enlace público de compra.'),
    folder_id: uuidString.nullable().optional().describe('UUID de la carpeta de metas.'),
    account_id: uuidString
      .optional()
      .describe('Cuenta desde la cual se registra el ahorro inicial cuando saved > 0.'),
  })
  .strict();

export const updateGoalSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    goal_id: uuidString.describe('UUID de la meta existente.'),
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(2000).nullable().optional().describe('null limpia la descripción.'),
    target: positiveAmount.optional(),
    saved: nonNegativeAmount.optional().describe('Ajuste manual del monto ahorrado.'),
    deadline: isoDateTimeString.nullable().optional().describe('null limpia la fecha límite.'),
    pinned: z.boolean().optional(),
    color: z.string().trim().max(50).optional(),
    emoji: z.string().trim().max(16).optional(),
    icon: iconRefSchema.nullable().optional().describe('null limpia el icono.'),
    image_url: imageUrlSchema.nullable().optional().describe('Atajo de icono; null limpia la imagen.'),
    purchase_url: purchaseUrlSchema.nullable().optional().describe('null limpia el enlace de compra.'),
    folder_id: uuidString.nullable().optional().describe('null saca la meta de su carpeta.'),
  })
  .strict();

export const createGoalFolderSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    name: z.string().trim().min(1).max(100).describe('Nombre de la carpeta.'),
    color: z.string().trim().max(50).optional(),
    icon: iconRefSchema.optional(),
    parent_id: uuidString.nullable().optional().describe('UUID de la carpeta padre (máximo 20 niveles).'),
    order: z.number().int().min(0).max(10_000).optional().describe('Orden visual dentro del nivel.'),
  })
  .strict();

export const updateGoalFolderSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    folder_id: uuidString.describe('UUID de la carpeta existente.'),
    name: z.string().trim().min(1).max(100).optional(),
    color: z.string().trim().max(50).optional(),
    icon: iconRefSchema.nullable().optional().describe('null limpia el icono.'),
    parent_id: uuidString.nullable().optional().describe('null mueve la carpeta a la raíz.'),
    order: z.number().int().min(0).max(10_000).optional(),
  })
  .strict();

export const createDebtSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    person: z.string().trim().min(1).max(100).describe('Nombre de la persona o entidad.'),
    concept: z.string().trim().min(1).max(140).describe('Concepto de la deuda.'),
    amount: positiveAmount.describe('Monto total original.'),
    direction: z
      .enum(['owed_to_me', 'i_owe'])
      .optional()
      .describe('owed_to_me = me deben; i_owe = yo debo (etiqueta internamente [yo_debo]).'),
    date: isoDateTimeString.optional(),
    due_date: isoDateTimeString.nullable().optional(),
    account_id: uuidString.nullable().optional(),
    note: z.string().trim().max(500).nullable().optional(),
    icon: iconRefSchema.optional(),
  })
  .strict();

export const updateDebtSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    debt_id: uuidString.describe('UUID de la deuda existente.'),
    person: z.string().trim().min(1).max(100).optional(),
    concept: z.string().trim().min(1).max(140).optional(),
    amount: positiveAmount.optional(),
    direction: z.enum(['owed_to_me', 'i_owe']).optional(),
    date: isoDateTimeString.optional(),
    due_date: isoDateTimeString.nullable().optional().describe('null limpia la fecha de vencimiento.'),
    account_id: uuidString.nullable().optional().describe('null desvincula la cuenta.'),
    note: z.string().trim().max(500).nullable().optional().describe('null limpia la nota.'),
    icon: iconRefSchema.nullable().optional().describe('null limpia el icono.'),
  })
  .strict();

export const prepareSoftDeleteSchema = z
  .object({
    entity_type: z
      .enum(['transaction', 'fixed_item', 'goal', 'goal_folder', 'debt', 'debt_payment'])
      .describe('Tipo de registro a enviar a papelera (las cuentas están bloqueadas).'),
    entity_id: uuidString.describe('UUID del registro a enviar a papelera.'),
  })
  .strict();

export const confirmSoftDeleteSchema = z
  .object({
    confirmation_token: z
      .string()
      .trim()
      .min(16)
      .max(256)
      .describe('Token único generado por prepare_soft_delete después de confirmar explícitamente con el usuario.'),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const restoreTrashItemSchema = z
  .object({
    idempotency_key: idempotencyKeySchema,
    entity_type: z
      .enum(['transaction', 'fixed_item', 'goal', 'goal_folder', 'debt', 'debt_payment'])
      .describe('Tipo de registro a restaurar desde la papelera de 30 días.'),
    entity_id: uuidString.describe('UUID del registro enviado a papelera.'),
  })
  .strict();

/**
 * Validates and returns the underlying ZodObject so MCP SDK `tools/list` emits
 * full JSON Schema properties and required fields.
 * (In Zod 4, `.refine()` / `.superRefine()` stay on ZodObject directly.)
 */
export function unwrapZodObjectSchema<T extends z.ZodTypeAny>(schema: T): z.ZodObject {
  if (!(schema instanceof z.ZodObject)) {
    throw new Error('Expected underlying ZodObject schema');
  }
  return schema;
}
