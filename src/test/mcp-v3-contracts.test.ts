import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  accountTypeSchema,
  createAccountSchema,
  createTransactionSchema,
  creditCardMetaSchema,
  installmentMetaSchema,
  investmentMetaSchema,
  updateAccountSchema,
  updateTransactionSchema,
} from "../../api/_lib/mcp/schemas";
import { registerWriteTools } from "../../api/_lib/mcp/tools-write";
import { executeRpcTool } from "../../api/_lib/mcp/audit.js";

vi.mock("../../api/_lib/mcp/audit.js", () => ({
  executeRpcTool: vi.fn(async (options: { rpcName: string; rpcParams: Record<string, unknown> }) => ({
    isError: false,
    content: [{ type: "text", text: "{}" }],
    structuredContent: { id: "00000000-0000-4000-8000-000000000111", ...options.rpcParams },
  })),
}));

const CARD_META = { creditLimit: 50000, cutDay: 5, dueDay: 20, last4: "1234" };
const INVESTMENT_META = {
  annualRatePct: 12.5,
  liquidity: "instant",
  compounding: "daily",
  lastYieldCreditedAt: "2026-11-15T12:00:00Z",
};
const INSTALLMENT_META = {
  months: 12,
  totalAmount: 12000,
  alreadyPaidCount: 1,
  firstBillingMonth: "2026-11",
};

const MIGRATION_PATH = path.resolve(
  __dirname,
  "../../supabase/migrations/20261219000000_credit_msi_investments.sql",
);
const migrationSql = fs.readFileSync(MIGRATION_PATH, "utf8");

function sqlFunctionBlock(name: string): string {
  const start = migrationSql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(start, `missing SQL function ${name}`).toBeGreaterThan(-1);
  const end = migrationSql.indexOf("$$;", start);
  expect(end, `unterminated SQL function ${name}`).toBeGreaterThan(start);
  return migrationSql.slice(start, end + 3);
}

describe("CP-06 — MCP v3 Zod schemas for credit, investments and MSI", () => {
  it("accepts the five account types and the strict metadata shapes", () => {
    for (const type of ["bank", "cash", "credit_card", "investment", "other"]) {
      expect(accountTypeSchema.safeParse(type).success).toBe(true);
    }
    expect(accountTypeSchema.safeParse("credit").success).toBe(false);
    expect(creditCardMetaSchema.safeParse(CARD_META).success).toBe(true);
    expect(investmentMetaSchema.safeParse(INVESTMENT_META).success).toBe(true);
    expect(installmentMetaSchema.safeParse(INSTALLMENT_META).success).toBe(true);
  });

  it("rejects PAN/CVV and out-of-range metadata keys", () => {
    expect(creditCardMetaSchema.safeParse({ ...CARD_META, cardNumber: "4111111111111111" }).success).toBe(false);
    expect(creditCardMetaSchema.safeParse({ ...CARD_META, pan: "4111111111111111" }).success).toBe(false);
    expect(creditCardMetaSchema.safeParse({ ...CARD_META, cvv: "123" }).success).toBe(false);
    expect(creditCardMetaSchema.safeParse({ ...CARD_META, last4: "123" }).success).toBe(false);
    expect(creditCardMetaSchema.safeParse({ ...CARD_META, cutDay: 32 }).success).toBe(false);
    expect(creditCardMetaSchema.safeParse({ ...CARD_META, creditLimit: 0 }).success).toBe(false);
    expect(investmentMetaSchema.safeParse({ ...INVESTMENT_META, annualRatePct: 101 }).success).toBe(false);
    expect(investmentMetaSchema.safeParse({ ...INVESTMENT_META, liquidity: "locked" }).success).toBe(false);
    expect(investmentMetaSchema.safeParse({ ...INVESTMENT_META, maturityDate: "15/11/2026" }).success).toBe(false);
    expect(installmentMetaSchema.safeParse({ ...INSTALLMENT_META, alreadyPaidCount: 12 }).success).toBe(false);
    expect(installmentMetaSchema.safeParse({ ...INSTALLMENT_META, months: 1 }).success).toBe(false);
    expect(installmentMetaSchema.safeParse({ ...INSTALLMENT_META, firstBillingMonth: "2026-13" }).success).toBe(
      false,
    );
    expect(installmentMetaSchema.safeParse({ ...INSTALLMENT_META, interestRate: 10 }).success).toBe(false);
  });

  it("enforces metadata compatibility with account and transaction types", () => {
    const cardAccount = {
      name: "Visa Oro",
      type: "credit_card",
      credit_card_meta: CARD_META,
    };
    expect(createAccountSchema.safeParse(cardAccount).success).toBe(true);
    expect(createAccountSchema.safeParse({ ...cardAccount, type: "bank" }).success).toBe(false);
    expect(createAccountSchema.safeParse({ name: "CETES", type: "investment" }).success).toBe(true);
    expect(
      createAccountSchema.safeParse({
        name: "CETES",
        type: "investment",
        investment_meta: INVESTMENT_META,
      }).success,
    ).toBe(true);
    expect(
      createAccountSchema.safeParse({
        name: "CETES",
        type: "bank",
        investment_meta: INVESTMENT_META,
      }).success,
    ).toBe(false);

    const accountId = "11111111-1111-4111-8111-111111111111";
    expect(updateAccountSchema.safeParse({ account_id: accountId, credit_card_meta: null }).success).toBe(true);
    expect(
      updateAccountSchema.safeParse({ account_id: accountId, investment_meta: null }).success,
    ).toBe(true);
    expect(
      updateAccountSchema.safeParse({
        account_id: accountId,
        type: "cash",
        credit_card_meta: CARD_META,
      }).success,
    ).toBe(false);

    const expenseBase = {
      type: "expense",
      category: "Tecnología",
      concept: "Laptop",
      amount: 12000,
    };
    expect(createTransactionSchema.safeParse({ ...expenseBase, installments: INSTALLMENT_META }).success).toBe(
      true,
    );
    expect(
      createTransactionSchema.safeParse({ ...expenseBase, installments: INSTALLMENT_META, is_yield: true }).success,
    ).toBe(true);
    expect(
      createTransactionSchema.safeParse({ ...expenseBase, type: "income", installments: INSTALLMENT_META }).success,
    ).toBe(false);

    const transactionId = "22222222-2222-4222-8222-222222222222";
    expect(updateTransactionSchema.safeParse({ transaction_id: transactionId, installments: null }).success).toBe(
      true,
    );
    expect(
      updateTransactionSchema.safeParse({
        transaction_id: transactionId,
        type: "income",
        installments: INSTALLMENT_META,
      }).success,
    ).toBe(false);
    expect(
      updateTransactionSchema.safeParse({ transaction_id: transactionId, is_yield: true }).success,
    ).toBe(true);
  });
});

describe("CP-06 — MCP write tools forward v3 RPC parameters", () => {
  const handlers = new Map<string, (args: unknown) => Promise<unknown>>();

  beforeEach(() => {
    vi.clearAllMocks();
    handlers.clear();
    const fakeServer = {
      registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<unknown>) {
        handlers.set(name, handler);
      },
    };
    registerWriteTools(
      fakeServer as unknown as Parameters<typeof registerWriteTools>[0],
      {
        sub: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        grantId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        clientId: "fp_client_test",
        scopes: [
          "mcp:write:accounts",
          "mcp:write:transactions",
        ],
        resource: "https://finance-pal.app/mcp",
        aal: "aal2",
      } as unknown as Parameters<typeof registerWriteTools>[1],
    );
  });

  async function callTool(name: string, args: unknown): Promise<Record<string, unknown>> {
    const handler = handlers.get(name);
    expect(handler, `missing tool handler ${name}`).toBeDefined();
    await handler?.(args);
    const calls = vi.mocked(executeRpcTool).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    return calls[calls.length - 1][0].rpcParams as Record<string, unknown>;
  }

  it("forwards account metadata and clear flags", async () => {
    const created = await callTool("create_account", {
      name: "Visa Oro",
      type: "credit_card",
      credit_card_meta: CARD_META,
    });
    expect(created.p_credit_card_meta).toEqual(CARD_META);
    expect(created.p_type).toBe("credit_card");

    const cleared = await callTool("update_account", {
      account_id: "11111111-1111-4111-8111-111111111111",
      credit_card_meta: null,
      investment_meta: INVESTMENT_META,
      type: "investment",
    });
    expect(cleared.p_clear_credit_card_meta).toBe(true);
    expect(cleared.p_credit_card_meta).toBeUndefined();
    expect(cleared.p_investment_meta).toEqual(INVESTMENT_META);
  });

  it("forwards installment plans, yield flags and clear flags", async () => {
    const created = await callTool("create_transaction", {
      type: "expense",
      category: "Tecnología",
      concept: "Laptop",
      amount: 12000,
      installments: INSTALLMENT_META,
      is_yield: true,
    });
    expect(created.p_installments).toEqual(INSTALLMENT_META);
    expect(created.p_is_yield).toBe(true);

    const cleared = await callTool("update_transaction", {
      transaction_id: "22222222-2222-4222-8222-222222222222",
      installments: null,
      is_yield: false,
    });
    expect(cleared.p_clear_installments).toBe(true);
    expect(cleared.p_installments).toBeUndefined();
    expect(cleared.p_is_yield).toBe(false);
  });
});

describe("CP-06 — MCP v3 SQL migration contracts", () => {
  it("drops the exact legacy overloads before redefining the four write RPCs", () => {
    const legacy = [
      "DROP FUNCTION IF EXISTS public.mcp_create_account(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB);",
      "DROP FUNCTION IF EXISTS public.mcp_update_account(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN);",
      "DROP FUNCTION IF EXISTS public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB);",
      "DROP FUNCTION IF EXISTS public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN);",
    ];
    let previousIndex = -1;
    for (const dropSql of legacy) {
      const index = migrationSql.indexOf(dropSql);
      expect(index, dropSql).toBeGreaterThan(previousIndex);
      previousIndex = index;
    }
  });

  it("hardens every new RPC with SECURITY DEFINER, empty search_path, timeout, grant context and service_role", () => {
    expect(migrationSql.replace(/--.*$/gm, "")).not.toMatch(/SET\s+(LOCAL\s+)?ROLE\b/i);
    const rpcSignatures: Array<[string, string, string]> = [
      [
        "mcp_create_account",
        "UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, JSONB, JSONB",
        "mcp:write:accounts', true",
      ],
      [
        "mcp_update_account",
        "UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, JSONB, BOOLEAN, BOOLEAN",
        "mcp:write:accounts', true",
      ],
      [
        "mcp_create_transaction",
        "UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN",
        "mcp:write:transactions', true",
      ],
      [
        "mcp_update_transaction",
        "UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN",
        "mcp:write:transactions', true",
      ],
    ];
    for (const [name, signature, context] of rpcSignatures) {
      const block = sqlFunctionBlock(name);
      expect(block).toContain("SECURITY DEFINER");
      expect(block).toContain("SET search_path = ''");
      expect(block).toContain("set_config('statement_timeout', '3000ms', true)");
      expect(block).toContain(`mcp_assert_grant_context(p_grant_id, '${context})`);
      expect(migrationSql).toContain(
        `REVOKE ALL ON FUNCTION public.${name}(${signature}) FROM PUBLIC, anon, authenticated;`,
      );
      expect(migrationSql).toContain(
        `GRANT EXECUTE ON FUNCTION public.${name}(${signature}) TO service_role;`,
      );
      expect(migrationSql).not.toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${name}\\([^)]*\\) TO (?:authenticated|anon|PUBLIC)`, "s"),
      );
    }
  });

  it("validates v3 metadata strictly and blocks PAN/CVV keys", () => {
    for (const helper of [
      "mcp_validate_credit_card_meta",
      "mcp_validate_investment_meta",
      "mcp_validate_installment_meta",
    ]) {
      const block = sqlFunctionBlock(helper);
      expect(block).toContain("SECURITY DEFINER");
      expect(block).toContain("SET search_path = ''");
      expect(migrationSql).toMatch(
        new RegExp(`REVOKE ALL ON FUNCTION public\\.${helper}\\(JSONB\\) FROM PUBLIC, anon, authenticated;`),
      );
      expect(migrationSql).toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${helper}\\(JSONB\\) TO service_role;`),
      );
    }
    const cardBlock = sqlFunctionBlock("mcp_validate_credit_card_meta");
    expect(cardBlock).toContain("p_meta ? 'cardNumber'");
    expect(cardBlock).toContain("p_meta ? 'pan'");
    expect(cardBlock).toContain("p_meta ? 'cvv'");
    expect(cardBlock).toContain("SENSITIVE_CARD_DATA_FORBIDDEN");
    expect(cardBlock).toContain("^[0-9]{4}$");
    expect(sqlFunctionBlock("mcp_create_transaction")).toContain("INSTALLMENTS_REQUIRE_EXPENSE");
    expect(sqlFunctionBlock("mcp_update_transaction")).toContain("p_clear_installments");
    expect(sqlFunctionBlock("mcp_update_account")).toContain("p_clear_credit_card_meta");
    expect(sqlFunctionBlock("mcp_update_account")).toContain("p_clear_investment_meta");
  });

  it("returns v3 fields from list_accounts and keeps overview keys backwards compatible", () => {
    const listAccounts = sqlFunctionBlock("mcp_list_accounts");
    expect(listAccounts).toContain("'credit_card_meta', a.credit_card_meta");
    expect(listAccounts).toContain("'investment_meta', a.investment_meta");
    expect(migrationSql).toMatch(
      /REVOKE ALL ON FUNCTION public\.mcp_list_accounts\(UUID\) FROM PUBLIC, anon, authenticated;/,
    );
    expect(migrationSql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.mcp_list_accounts\(UUID\) TO service_role;/,
    );

    const overview = sqlFunctionBlock("mcp_get_financial_overview");
    for (const key of [
      "'period'",
      "'total_balance'",
      "'month_income'",
      "'month_expenses'",
      "'month_savings'",
      "'month_transfers'",
      "'month_net_cashflow'",
      "'transaction_count'",
      "'goals_saved_total'",
      "'goals_target_total'",
      "'debts_owed_to_me_remaining'",
      "'debts_i_owe_remaining'",
      "'available_liquid'",
      "'investments_total'",
      "'credit_cards_used'",
    ]) {
      expect(overview).toContain(key);
    }
    expect(overview).toContain("a.type IN ('cash', 'bank', 'other')");
    expect(overview).toContain("set_config('statement_timeout', '3000ms', true)");
    expect(overview).toContain("public.mcp_effective_expense_amount");
    expect(migrationSql).toMatch(
      /REVOKE ALL ON FUNCTION public\.mcp_get_financial_overview\(UUID, INTEGER, INTEGER\) FROM PUBLIC, anon, authenticated;/,
    );
    expect(migrationSql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.mcp_get_financial_overview\(UUID, INTEGER, INTEGER\) TO service_role;/,
    );
  });

  it("hardens safe views, payment-method rules, balances and MSI proration in SQL", () => {
    expect(migrationSql).toContain("REVOKE ALL ON public.accounts_safe FROM PUBLIC, anon;");
    expect(migrationSql).toContain("REVOKE ALL ON public.transactions_safe FROM PUBLIC, anon;");

    const payMethod = sqlFunctionBlock("mcp_validate_payment_method");
    expect(payMethod).toContain("v_acc_type = 'credit_card' AND p_payment_method <> 'card'");
    expect(payMethod).toContain("v_acc_type = 'investment' AND p_payment_method <> 'transfer'");
    expect(migrationSql).toContain(
      "REVOKE ALL ON FUNCTION public.mcp_validate_payment_method(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;",
    );
    expect(migrationSql).toContain(
      "GRANT EXECUTE ON FUNCTION public.mcp_validate_payment_method(UUID, UUID, TEXT) TO service_role;",
    );

    const balances = sqlFunctionBlock("mcp_compute_account_balances");
    expect(balances).toContain("type NOT IN ('credit_card', 'investment')");
    expect(balances).toContain("alreadyPaidCount");
    expect(migrationSql).toContain(
      "REVOKE ALL ON FUNCTION public.mcp_compute_account_balances(UUID) FROM PUBLIC, anon, authenticated;",
    );
    expect(migrationSql).toContain(
      "GRANT EXECUTE ON FUNCTION public.mcp_compute_account_balances(UUID) TO service_role;",
    );

    const msiFn = sqlFunctionBlock("mcp_effective_expense_amount");
    expect(msiFn).toContain("SECURITY DEFINER");
    expect(msiFn).toContain("SET search_path = ''");
    expect(msiFn).toContain("settledEarlyAt");
    expect(migrationSql).toContain(
      "REVOKE ALL ON FUNCTION public.mcp_effective_expense_amount(TEXT, NUMERIC, TIMESTAMPTZ, JSONB, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;",
    );
    expect(migrationSql).toContain(
      "GRANT EXECUTE ON FUNCTION public.mcp_effective_expense_amount(TEXT, NUMERIC, TIMESTAMPTZ, JSONB, INTEGER, INTEGER) TO service_role;",
    );

    for (const writeFn of ["mcp_create_transaction", "mcp_update_transaction"]) {
      const block = sqlFunctionBlock(writeFn);
      expect(block).toContain("CREDIT_CARD_TRANSFER_OUT_NOT_ALLOWED");
      expect(block).toContain("SAVING_NOT_ALLOWED_ON_CREDIT_CARD");
      expect(block).toContain("INSTALLMENTS_REQUIRE_CREDIT_CARD");
    }

    // Balanced $$ dollar-quote delimiters across the entire migration
    expect(migrationSql.match(/(?:\bAS|DO)\s+\$\$/g)?.length).toBe(
      migrationSql.match(/\$\$;/g)?.length,
    );
  });
});
