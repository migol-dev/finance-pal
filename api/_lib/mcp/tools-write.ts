import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ErrorCode, McpError, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { z } from 'zod';
import { generateOpaqueToken, sha256Hex, type McpTokenPayload } from '../oauth/crypto.js';
import { normalizeSafePurchaseUrl } from '../url-safety.js';
import { executeRpcTool } from './audit.js';
import {
  confirmSoftDeleteSchema,
  contributeGoalSchema,
  createAccountSchema,
  createDebtSchema,
  createFixedItemSchema,
  createGoalFolderSchema,
  createGoalSchema,
  createTransactionSchema,
  finalizeGoalSchema,
  prepareSoftDeleteSchema,
  recordDebtPaymentSchema,
  restoreTrashItemSchema,
  spendGoalSchema,
  toggleFixedItemSchema,
  unwrapZodObjectSchema,
  updateAccountSchema,
  updateDebtPaymentSchema,
  updateDebtSchema,
  updateFixedItemSchema,
  updateGoalFolderSchema,
  updateGoalSchema,
  updateTransactionSchema,
} from './schemas.js';

const WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  idempotentHint: false,
  destructiveHint: false,
  openWorldHint: false,
} as const;

const DESTRUCTIVE_PREPARE_ANNOTATIONS = {
  readOnlyHint: false,
  idempotentHint: false,
  destructiveHint: true,
  openWorldHint: false,
} as const;

const DESTRUCTIVE_CONFIRM_ANNOTATIONS = {
  readOnlyHint: false,
  idempotentHint: true,
  destructiveHint: true,
  openWorldHint: false,
} as const;

const RESTORE_ANNOTATIONS = {
  readOnlyHint: false,
  idempotentHint: true,
  destructiveHint: false,
  openWorldHint: false,
} as const;

export const MCP_WRITE_TOOL_NAMES = new Set([
  'create_account',
  'update_account',
  'create_transaction',
  'update_transaction',
  'toggle_fixed_item',
  'create_fixed_item',
  'update_fixed_item',
  'contribute_goal',
  'spend_goal',
  'finalize_goal',
  'record_debt_payment',
  'update_debt_payment',
  'create_goal',
  'update_goal',
  'create_goal_folder',
  'update_goal_folder',
  'create_debt',
  'update_debt',
  'prepare_soft_delete',
  'confirm_soft_delete',
  'restore_trash_item',
]);

type RpcParams = Record<string, unknown>;

function clearable(value: unknown, param: string, clearParam: string): RpcParams {
  if (value === undefined) return {};
  if (value === null) return { [clearParam]: true };
  return { [param]: value };
}

function optional(value: unknown, param: string): RpcParams {
  if (value === undefined || value === null) return {};
  return { [param]: value };
}

function compactDigits(value: string | null | undefined): string | null | undefined {
  if (typeof value !== 'string') return value;
  return value.replace(/[\s-]+/g, '').trim();
}

function normalizeExternalPayeeInput(
  payee: { name?: string; bank?: string; clabe?: string } | null | undefined,
): { name?: string; bank?: string; clabe?: string } | null | undefined {
  if (!payee) return payee;
  return {
    ...payee,
    ...(payee.clabe !== undefined ? { clabe: compactDigits(payee.clabe) ?? undefined } : {}),
  };
}

function normalizePurchaseUrlInput(url: string | null | undefined): string | null | undefined {
  if (typeof url !== 'string') return url;
  return normalizeSafePurchaseUrl(url);
}

function goalIconParams(icon: unknown, imageUrl: unknown): RpcParams {
  if (imageUrl !== undefined && imageUrl !== null) {
    return { p_image_url: imageUrl };
  }
  if (icon !== undefined && icon !== null) {
    return { p_icon: icon };
  }
  if (imageUrl === null || icon === null) {
    return { p_clear_icon: true };
  }
  return {};
}

type WriteToolAnnotations =
  | typeof WRITE_ANNOTATIONS
  | typeof DESTRUCTIVE_PREPARE_ANNOTATIONS
  | typeof DESTRUCTIVE_CONFIRM_ANNOTATIONS
  | typeof RESTORE_ANNOTATIONS;

/**
 * Registers a write tool with an unwrapped ZodObject for `tools/list` JSON Schema
 * generation while enforcing the full Zod schema (including `.superRefine()`) at call time.
 */
function registerValidatedWriteTool<S extends z.ZodTypeAny>(
  server: McpServer,
  name: string,
  meta: {
    title: string;
    description: string;
    schema: S;
    annotations: WriteToolAnnotations;
  },
  handler: (args: z.infer<S>) => Promise<CallToolResult>,
): void {
  const objectSchema = unwrapZodObjectSchema(meta.schema);
  server.registerTool(
    name,
    {
      title: meta.title,
      description: meta.description,
      inputSchema: objectSchema,
      annotations: meta.annotations,
    },
    async (rawArgs: unknown) => {
      const parsed = meta.schema.safeParse(rawArgs);
      if (!parsed.success) {
        const msg = parsed.error.issues
          .map((issue) => `${issue.message}${issue.path.length > 0 ? ` at ${issue.path.join('.')}` : ''}`)
          .join('\n');
        throw new McpError(
          ErrorCode.InvalidParams,
          `Input validation error: Invalid arguments for tool ${name}: ${msg}`,
        );
      }
      return handler(parsed.data);
    },
  );
}

export function registerWriteTools(server: McpServer, token: McpTokenPayload): void {
  registerValidatedWriteTool(
    server,
    'create_account',
    {
      title: 'Crear Cuenta Financiera',
      description:
        'Crea una cuenta bancaria, de efectivo, tarjeta de crédito, inversión u otra. Las cuentas bank aceptan bank, clabe (18 dígitos) y holder_name; cash acepta denominations coherentes con initial_balance; credit_card acepta credit_card_meta y investment acepta investment_meta (sin PAN/CVV).',
      schema: createAccountSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'create_account',
        requiredScope: 'mcp:write:accounts',
        isWrite: true,
        rpcName: 'mcp_create_account',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_name: args.name,
          p_type: args.type,
          ...(args.currency !== undefined ? { p_currency: args.currency } : {}),
          ...(args.initial_balance !== undefined ? { p_initial_balance: args.initial_balance } : {}),
          ...(args.bank !== undefined ? { p_bank: args.bank } : {}),
          ...(args.clabe !== undefined ? { p_clabe: compactDigits(args.clabe) } : {}),
          ...(args.holder_name !== undefined ? { p_holder_name: args.holder_name } : {}),
          ...(args.denominations !== undefined ? { p_denominations: args.denominations } : {}),
          ...(args.credit_card_meta !== undefined
            ? { p_credit_card_meta: args.credit_card_meta }
            : {}),
          ...(args.investment_meta !== undefined
            ? { p_investment_meta: args.investment_meta }
            : {}),
        },
        summarize: (res) => ({ entity_type: 'account', entity_id: res.id }),
      }),
  );

  registerValidatedWriteTool(
    server,
    'update_account',
    {
      title: 'Editar Cuenta Financiera',
      description:
        'Actualiza una cuenta existente. Envía null en bank, clabe, holder_name, denominations, credit_card_meta o investment_meta para limpiarlos. No permite eliminar cuentas.',
      schema: updateAccountSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'update_account',
        requiredScope: 'mcp:write:accounts',
        isWrite: true,
        rpcName: 'mcp_update_account',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_account_id: args.account_id,
          ...optional(args.name, 'p_name'),
          ...optional(args.type, 'p_type'),
          ...optional(args.currency, 'p_currency'),
          ...optional(args.initial_balance, 'p_initial_balance'),
          ...clearable(args.bank, 'p_bank', 'p_clear_bank'),
          ...clearable(compactDigits(args.clabe), 'p_clabe', 'p_clear_clabe'),
          ...clearable(args.holder_name, 'p_holder_name', 'p_clear_holder_name'),
          ...clearable(args.denominations, 'p_denominations', 'p_clear_denominations'),
          ...clearable(args.credit_card_meta, 'p_credit_card_meta', 'p_clear_credit_card_meta'),
          ...clearable(args.investment_meta, 'p_investment_meta', 'p_clear_investment_meta'),
        },
        summarize: () => ({ entity_type: 'account', entity_id: args.account_id }),
      }),
  );

  registerValidatedWriteTool(
    server,
    'create_transaction',
    {
      title: 'Crear Movimiento',
      description:
        'Registra un ingreso, gasto, ahorro o transferencia con icono y, para pagos externos, external_payee (solo payment_method="transfer"). Los gastos aceptan installments (plan MSI) e is_yield marca rendimientos de inversión. Efectivo solo acepta "cash"; banco "card" o "transfer".',
      schema: createTransactionSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'create_transaction',
        requiredScope: 'mcp:write:transactions',
        isWrite: true,
        rpcName: 'mcp_create_transaction',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_type: args.type,
          p_category: args.category,
          p_concept: args.concept,
          p_amount: args.amount,
          ...optional(args.date, 'p_date'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.transfer_to_account_id, 'p_transfer_to_account_id'),
          ...optional(args.payment_method, 'p_payment_method'),
          ...optional(args.note, 'p_note'),
          ...optional(args.icon, 'p_icon'),
          ...optional(normalizeExternalPayeeInput(args.external_payee), 'p_external_payee'),
          ...optional(args.installments, 'p_installments'),
          ...optional(args.is_yield, 'p_is_yield'),
          ...optional(args.goal_meta, 'p_goal_meta'),
        },
        summarize: (res) => ({ entity_type: 'transaction', entity_id: res.id, amount: args.amount }),
      }),
  );

  registerValidatedWriteTool(
    server,
    'update_transaction',
    {
      title: 'Editar Movimiento',
      description:
        'Actualiza cualquier campo editable de un movimiento manual: tipo, categoría, concepto, monto, fecha, nota, icono, método, cuentas, external_payee, installments e is_yield. Envía null para limpiar nota, icono, external_payee o installments. Los movimientos programados son inmutables.',
      schema: updateTransactionSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'update_transaction',
        requiredScope: 'mcp:write:transactions',
        isWrite: true,
        rpcName: 'mcp_update_transaction',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_transaction_id: args.transaction_id,
          ...optional(args.type, 'p_type'),
          ...optional(args.category, 'p_category'),
          ...optional(args.concept, 'p_concept'),
          ...optional(args.amount, 'p_amount'),
          ...optional(args.date, 'p_date'),
          ...clearable(args.note, 'p_note', 'p_clear_note'),
          ...optional(args.payment_method, 'p_payment_method'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.transfer_to_account_id, 'p_transfer_to_account_id'),
          ...clearable(normalizeExternalPayeeInput(args.external_payee), 'p_external_payee', 'p_clear_external_payee'),
          ...clearable(args.icon, 'p_icon', 'p_clear_icon'),
          ...clearable(args.installments, 'p_installments', 'p_clear_installments'),
          ...optional(args.is_yield, 'p_is_yield'),
          ...clearable(args.goal_meta, 'p_goal_meta', 'p_clear_goal_meta'),
        },
        summarize: () => ({ entity_type: 'transaction', entity_id: args.transaction_id }),
      }),
  );

  server.registerTool(
    'toggle_fixed_item',
    {
      title: 'Activar o Pausar Elemento Fijo',
      description: 'Activa o pausa un gasto o ingreso fijo existente.',
      inputSchema: toggleFixedItemSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'toggle_fixed_item',
        requiredScope: 'mcp:write:fixed_items',
        isWrite: true,
        rpcName: 'mcp_toggle_fixed_item',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_fixed_item_id: args.fixed_item_id,
          ...(args.active !== undefined ? { p_active: args.active } : {}),
        },
        summarize: () => ({ entity_type: 'fixed_item', entity_id: args.fixed_item_id }),
      }),
  );

  server.registerTool(
    'create_fixed_item',
    {
      title: 'Crear Gasto o Ingreso Fijo',
      description:
        'Crea un compromiso recurrente (mensual, quincenal, semanal, anual, etc.) con prioridad, día de pago, cuenta, nota, icono y estado activo.',
      inputSchema: createFixedItemSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'create_fixed_item',
        requiredScope: 'mcp:write:fixed_items',
        isWrite: true,
        rpcName: 'mcp_create_fixed_item',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_type: args.type,
          p_category: args.category,
          p_concept: args.concept,
          p_amount: args.amount,
          p_frequency: args.frequency,
          ...optional(args.priority, 'p_priority'),
          ...optional(args.start_date, 'p_start_date'),
          ...optional(args.end_date, 'p_end_date'),
          ...optional(args.pay_day, 'p_pay_day'),
          ...optional(args.pay_week_day, 'p_pay_week_day'),
          ...optional(args.payment_method, 'p_payment_method'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.note, 'p_note'),
          ...optional(args.icon, 'p_icon'),
          ...(args.active !== undefined ? { p_active: args.active } : {}),
        },
        summarize: (res) => ({
          entity_type: 'fixed_item',
          entity_id: res.id,
          amount: args.amount,
          frequency: args.frequency,
        }),
      }),
  );

  server.registerTool(
    'update_fixed_item',
    {
      title: 'Editar Gasto o Ingreso Fijo',
      description:
        'Edita todos los campos de un fijo, revalidando pay_day/pay_week_day según la frecuencia. Envía null para limpiar pay_day, pay_week_day, note, icon o account_id.',
      inputSchema: updateFixedItemSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'update_fixed_item',
        requiredScope: 'mcp:write:fixed_items',
        isWrite: true,
        rpcName: 'mcp_update_fixed_item',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_fixed_item_id: args.fixed_item_id,
          ...optional(args.type, 'p_type'),
          ...optional(args.category, 'p_category'),
          ...optional(args.concept, 'p_concept'),
          ...optional(args.amount, 'p_amount'),
          ...optional(args.frequency, 'p_frequency'),
          ...optional(args.priority, 'p_priority'),
          ...optional(args.start_date, 'p_start_date'),
          ...optional(args.end_date, 'p_end_date'),
          ...clearable(args.pay_day, 'p_pay_day', 'p_clear_pay_day'),
          ...clearable(args.pay_week_day, 'p_pay_week_day', 'p_clear_pay_week_day'),
          ...optional(args.payment_method, 'p_payment_method'),
          ...clearable(args.account_id, 'p_account_id', 'p_clear_account'),
          ...clearable(args.note, 'p_note', 'p_clear_note'),
          ...clearable(args.icon, 'p_icon', 'p_clear_icon'),
          ...(args.active !== undefined ? { p_active: args.active } : {}),
        },
        summarize: () => ({ entity_type: 'fixed_item', entity_id: args.fixed_item_id }),
      }),
  );

  server.registerTool(
    'contribute_goal',
    {
      title: 'Aportar o Retirar de Meta de Ahorro',
      description:
        'Registra atómicamente una aportación (monto positivo) o un retiro parcial (monto negativo) en una meta y su movimiento asociado.',
      inputSchema: contributeGoalSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'contribute_goal',
        requiredScope: 'mcp:write:goals',
        isWrite: true,
        rpcName: 'mcp_contribute_goal',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_goal_id: args.goal_id,
          p_amount: args.amount,
          ...optional(args.date, 'p_date'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.note, 'p_note'),
        },
        summarize: () => ({ entity_type: 'goal', entity_id: args.goal_id, amount: args.amount }),
      }),
  );

  server.registerTool(
    'spend_goal',
    {
      title: 'Gastar de Meta de Ahorro Cumplida',
      description:
        'Registra un gasto real vinculado a una meta cumplida, liberando lo ya apartado sin doble descuento y excluyéndolo por defecto de presupuestos mensuales.',
      inputSchema: spendGoalSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'spend_goal',
        requiredScope: 'mcp:write:goals',
        isWrite: true,
        rpcName: 'mcp_spend_goal',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_goal_id: args.goal_id,
          p_concept: args.concept,
          p_amount: args.amount,
          ...optional(args.category, 'p_category'),
          ...optional(args.date, 'p_date'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.payment_method, 'p_payment_method'),
          ...optional(args.note, 'p_note'),
          ...(args.count_in_budget !== undefined ? { p_count_in_budget: args.count_in_budget } : {}),
          ...(args.finalize_after !== undefined ? { p_finalize_after: args.finalize_after } : {}),
          ...optional(args.installments, 'p_installments'),
        },
        summarize: () => ({ entity_type: 'goal', entity_id: args.goal_id, amount: args.amount }),
      }),
  );

  server.registerTool(
    'finalize_goal',
    {
      title: 'Finalizar Meta de Ahorro y Asignar Sobrante',
      description:
        'Marca una meta cumplida como finalizada y opcionalmente devuelve el sobrante a disponible o lo transfiere a otra meta activa sin duplicar ahorro mensual.',
      inputSchema: finalizeGoalSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'finalize_goal',
        requiredScope: 'mcp:write:goals',
        isWrite: true,
        rpcName: 'mcp_finalize_goal',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_goal_id: args.goal_id,
          p_surplus_action: args.surplus_action,
          ...optional(args.surplus_account_id, 'p_surplus_account_id'),
          ...optional(args.target_goal_id, 'p_target_goal_id'),
          ...optional(args.date, 'p_date'),
        },
        summarize: () => ({ entity_type: 'goal', entity_id: args.goal_id }),
      }),
  );

  registerValidatedWriteTool(
    server,
    'record_debt_payment',
    {
      title: 'Registrar Abono de Deuda',
      description:
        'Registra un pago o cobro parcial/total ligado a una deuda, con método, cuenta interna destino o external_payee para transferencias externas.',
      schema: recordDebtPaymentSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'record_debt_payment',
        requiredScope: 'mcp:write:debts',
        isWrite: true,
        rpcName: 'mcp_record_debt_payment',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_debt_id: args.debt_id,
          p_amount: args.amount,
          ...optional(args.date, 'p_date'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.payment_method, 'p_payment_method'),
          ...optional(args.note, 'p_note'),
          ...optional(args.transfer_to_account_id, 'p_transfer_to_account_id'),
          ...optional(normalizeExternalPayeeInput(args.external_payee), 'p_external_payee'),
        },
        summarize: () => ({ entity_type: 'debt_payment', entity_id: args.debt_id, amount: args.amount }),
      }),
  );

  registerValidatedWriteTool(
    server,
    'update_debt_payment',
    {
      title: 'Editar Abono de Deuda',
      description:
        'Edita un abono existente (monto, fecha, cuenta, método, nota, transferencia interna o external_payee). Envía null para limpiar note, external_payee o transfer_to_account_id.',
      schema: updateDebtPaymentSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'update_debt_payment',
        requiredScope: 'mcp:write:debts',
        isWrite: true,
        rpcName: 'mcp_update_debt_payment',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_payment_id: args.payment_id,
          ...optional(args.amount, 'p_amount'),
          ...optional(args.date, 'p_date'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.payment_method, 'p_payment_method'),
          ...clearable(args.note, 'p_note', 'p_clear_note'),
          ...clearable(normalizeExternalPayeeInput(args.external_payee), 'p_external_payee', 'p_clear_external_payee'),
          ...clearable(args.transfer_to_account_id, 'p_transfer_to_account_id', 'p_clear_transfer_target'),
        },
        summarize: () => ({ entity_type: 'debt_payment', entity_id: args.payment_id }),
      }),
  );

  server.registerTool(
    'create_goal',
    {
      title: 'Crear Meta de Ahorro',
      description:
        'Crea una meta con descripción, objetivo, fecha opcional, emoji, icono o image_url HTTPS, enlace de compra, carpeta y ahorro inicial.',
      inputSchema: createGoalSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'create_goal',
        requiredScope: 'mcp:write:goals',
        isWrite: true,
        rpcName: 'mcp_create_goal',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_name: args.name,
          ...optional(args.description, 'p_description'),
          p_target: args.target,
          ...(args.saved !== undefined ? { p_saved: args.saved } : {}),
          ...optional(args.deadline, 'p_deadline'),
          ...(args.pinned !== undefined ? { p_pinned: args.pinned } : {}),
          ...optional(args.color, 'p_color'),
          ...optional(args.emoji, 'p_emoji'),
          ...optional(args.icon, 'p_icon'),
          ...optional(args.image_url, 'p_image_url'),
          ...optional(normalizePurchaseUrlInput(args.purchase_url), 'p_purchase_url'),
          ...optional(args.folder_id, 'p_folder_id'),
          ...optional(args.account_id, 'p_account_id'),
        },
        summarize: (res) => ({ entity_type: 'goal', entity_id: res.id, amount: args.target }),
      }),
  );

  server.registerTool(
    'update_goal',
    {
      title: 'Editar Meta de Ahorro',
      description:
        'Edita todos los campos de una meta y desfija automáticamente las demás si pinned=true. Envía null para limpiar deadline, description, purchase_url, folder_id o icon/image_url.',
      inputSchema: updateGoalSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'update_goal',
        requiredScope: 'mcp:write:goals',
        isWrite: true,
        rpcName: 'mcp_update_goal',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_goal_id: args.goal_id,
          ...optional(args.name, 'p_name'),
          ...clearable(args.description, 'p_description', 'p_clear_description'),
          ...optional(args.target, 'p_target'),
          ...optional(args.saved, 'p_saved'),
          ...clearable(args.deadline, 'p_deadline', 'p_clear_deadline'),
          ...(args.pinned !== undefined ? { p_pinned: args.pinned } : {}),
          ...optional(args.color, 'p_color'),
          ...optional(args.emoji, 'p_emoji'),
          ...goalIconParams(args.icon, args.image_url),
          ...clearable(normalizePurchaseUrlInput(args.purchase_url), 'p_purchase_url', 'p_clear_purchase_url'),
          ...clearable(args.folder_id, 'p_folder_id', 'p_clear_folder_id'),
        },
        summarize: () => ({ entity_type: 'goal', entity_id: args.goal_id }),
      }),
  );

  server.registerTool(
    'create_goal_folder',
    {
      title: 'Crear Carpeta de Metas',
      description:
        'Crea una carpeta de metas con color, icono, carpeta padre y orden. La jerarquía admite hasta 20 niveles y no permite ciclos.',
      inputSchema: createGoalFolderSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'create_goal_folder',
        requiredScope: 'mcp:write:goals',
        isWrite: true,
        rpcName: 'mcp_create_goal_folder',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_name: args.name,
          ...optional(args.color, 'p_color'),
          ...optional(args.icon, 'p_icon'),
          ...optional(args.parent_id, 'p_parent_id'),
          ...(args.order !== undefined ? { p_order: args.order } : {}),
        },
        summarize: (res) => ({ entity_type: 'goal_folder', entity_id: res.id }),
      }),
  );

  server.registerTool(
    'update_goal_folder',
    {
      title: 'Editar Carpeta de Metas',
      description:
        'Edita nombre, color, icono, parent_id u orden. Envía parent_id=null para mover a la raíz o icon=null para limpiar el icono. Rechaza ciclos y profundidad > 20.',
      inputSchema: updateGoalFolderSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'update_goal_folder',
        requiredScope: 'mcp:write:goals',
        isWrite: true,
        rpcName: 'mcp_update_goal_folder',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_folder_id: args.folder_id,
          ...optional(args.name, 'p_name'),
          ...optional(args.color, 'p_color'),
          ...clearable(args.icon, 'p_icon', 'p_clear_icon'),
          ...clearable(args.parent_id, 'p_parent_id', 'p_clear_parent'),
          ...(args.order !== undefined ? { p_order: args.order } : {}),
        },
        summarize: () => ({ entity_type: 'goal_folder', entity_id: args.folder_id }),
      }),
  );

  server.registerTool(
    'create_debt',
    {
      title: 'Crear Deuda o Préstamo',
      description:
        'Crea una deuda nueva con dirección, fecha, vencimiento, cuenta, nota e icono. Usa direction="i_owe" cuando el usuario debe dinero (etiqueta [yo_debo]).',
      inputSchema: createDebtSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'create_debt',
        requiredScope: 'mcp:write:debts',
        isWrite: true,
        rpcName: 'mcp_create_debt',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_person: args.person,
          p_concept: args.concept,
          p_amount: args.amount,
          ...optional(args.direction, 'p_direction'),
          ...optional(args.date, 'p_date'),
          ...optional(args.due_date, 'p_due_date'),
          ...optional(args.account_id, 'p_account_id'),
          ...optional(args.note, 'p_note'),
          ...optional(args.icon, 'p_icon'),
        },
        summarize: (res) => ({
          entity_type: 'debt',
          entity_id: res.id,
          amount: args.amount,
          direction: args.direction ?? 'owed_to_me',
        }),
      }),
  );

  server.registerTool(
    'update_debt',
    {
      title: 'Editar Deuda o Préstamo',
      description:
        'Edita una deuda existente. Envía null para limpiar due_date, account_id, note o icon. Cambiar direction recalcula la etiqueta interna [yo_debo].',
      inputSchema: updateDebtSchema,
      annotations: WRITE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'update_debt',
        requiredScope: 'mcp:write:debts',
        isWrite: true,
        rpcName: 'mcp_update_debt',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_debt_id: args.debt_id,
          ...optional(args.person, 'p_person'),
          ...optional(args.concept, 'p_concept'),
          ...optional(args.amount, 'p_amount'),
          ...optional(args.direction, 'p_direction'),
          ...optional(args.date, 'p_date'),
          ...clearable(args.due_date, 'p_due_date', 'p_clear_due_date'),
          ...clearable(args.account_id, 'p_account_id', 'p_clear_account'),
          ...clearable(args.note, 'p_note', 'p_clear_note'),
          ...clearable(args.icon, 'p_icon', 'p_clear_icon'),
        },
        summarize: () => ({ entity_type: 'debt', entity_id: args.debt_id }),
      }),
  );

  server.registerTool(
    'prepare_soft_delete',
    {
      title: 'Preparar Envío a Papelera (Paso 1/2)',
      description:
        'Paso 1 de 2 para enviar un registro (movimiento, fijo, meta, carpeta, deuda o abono) a la papelera recuperable por 30 días. Genera un token válido 120s. Muestra la vista previa y obtén confirmación antes de confirm_soft_delete. Las cuentas y movimientos programados están bloqueados.',
      inputSchema: prepareSoftDeleteSchema,
      annotations: DESTRUCTIVE_PREPARE_ANNOTATIONS,
    },
    async (args) => {
      const confirmationToken = generateOpaqueToken(24);
      const tokenHash = sha256Hex(confirmationToken);

      return executeRpcTool({
        token,
        toolName: 'prepare_soft_delete',
        requiredScope: 'mcp:delete:soft',
        isWrite: true,
        rpcName: 'mcp_prepare_soft_delete',
        rpcParams: {
          p_grant_id: token.grantId,
          p_entity_type: args.entity_type,
          p_entity_id: args.entity_id,
          p_token_hash: tokenHash,
        },
        transform: (res) => ({
          ...res,
          confirmation_token: confirmationToken,
          next_step_instruction:
            'Pide confirmación explícita al usuario mostrando el resumen de `preview` antes de llamar `confirm_soft_delete`. El registro podrá recuperarse durante 30 días en Ajustes › Conectores IA › Papelera.',
        }),
        summarize: () => ({ entity_type: args.entity_type, entity_id: args.entity_id, status: 'prepared' }),
      });
    },
  );

  server.registerTool(
    'confirm_soft_delete',
    {
      title: 'Confirmar Envío a Papelera (Paso 2/2)',
      description:
        'Paso 2 de 2: Marca deleted_at en un único registro usando el confirmation_token de prepare_soft_delete tras confirmación del usuario. Recuperable por 30 días.',
      inputSchema: confirmSoftDeleteSchema,
      annotations: DESTRUCTIVE_CONFIRM_ANNOTATIONS,
    },
    async (args) => {
      const tokenHash = sha256Hex(args.confirmation_token);
      return executeRpcTool({
        token,
        toolName: 'confirm_soft_delete',
        requiredScope: 'mcp:delete:soft',
        isWrite: true,
        rpcName: 'mcp_confirm_soft_delete',
        rpcParams: {
          p_grant_id: token.grantId,
          p_token_hash: tokenHash,
          p_idempotency_key: args.idempotency_key ?? null,
        },
        summarize: (res) => ({
          entity_type: res.entity_type,
          entity_id: res.entity_id,
          status: 'soft_deleted',
        }),
      });
    },
  );

  server.registerTool(
    'restore_trash_item',
    {
      title: 'Restaurar desde Papelera',
      description:
        'Restaura íntegramente un registro enviado a la papelera en los últimos 30 días. No permite purgas permanentes ni eliminación de cuentas.',
      inputSchema: restoreTrashItemSchema,
      annotations: RESTORE_ANNOTATIONS,
    },
    async (args) =>
      executeRpcTool({
        token,
        toolName: 'restore_trash_item',
        requiredScope: 'mcp:delete:soft',
        isWrite: true,
        rpcName: 'mcp_restore_trash_item',
        rpcParams: {
          p_grant_id: token.grantId,
          p_idempotency_key: args.idempotency_key ?? null,
          p_entity_type: args.entity_type,
          p_entity_id: args.entity_id,
        },
        summarize: () => ({ entity_type: args.entity_type, entity_id: args.entity_id, status: 'restored' }),
      }),
  );
}
