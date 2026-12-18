import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const mocks = vi.hoisted(() => {
  const upserts: Array<{ table: string; payload: Record<string, unknown> }> = [];
  const updates: Array<{ table: string; payload: Record<string, unknown> }> = [];
  const selects: Array<{ table: string; cols: string }> = [];
  const rowsByTable: Record<string, unknown[]> = {};
  const mockFrom = vi.fn((table: string) => ({
    upsert: vi.fn(async (payload: Record<string, unknown>) => {
      upserts.push({ table, payload });
      return { error: null };
    }),
    update: vi.fn((payload: Record<string, unknown>) => {
      updates.push({ table, payload });
      return { eq: () => ({ eq: async () => ({ error: null }) }) };
    }),
    select: vi.fn((cols: string, opts?: { head?: boolean }) => {
      selects.push({ table, cols });
      const rows = rowsByTable[table] ?? [];
      const data = opts?.head ? null : rows;
      const count = opts?.head ? 0 : rows.length;
      return {
        eq: vi.fn(() =>
          Object.assign(Promise.resolve({ data, count, error: null }), {
            order: async () => ({ data, error: null }),
          })
        ),
      };
    }),
    delete: vi.fn(() => ({
      eq: vi.fn(() => ({
        in: vi.fn(async () => ({ error: null })),
      })),
    })),
  }));
  return { upserts, updates, selects, rowsByTable, mockFrom };
});

vi.mock("@/lib/supabase", () => ({
  isSupabaseEnabled: false,
  supabase: { from: mocks.mockFrom },
}));

vi.mock("@/services/settings.service", () => ({
  fetchUserSettings: vi.fn(async () => null),
  upsertUserSettings: vi.fn(async () => undefined),
}));

import { CURRENT_SCHEMA_VERSION, migrateData, sanitizeMigratedData } from "@/lib/schema-migrations";
import {
  SCHEMA_VERSION,
  sanitizeAccount,
  sanitizeAccountForExport,
  sanitizeNotificationPrefs,
  sanitizeTx,
} from "@/lib/sanitizers";
import {
  accountSchema,
  creditCardMetaSchema,
  installmentMetaSchema,
  investmentMetaSchema,
  notificationPreferencesSchema,
  transactionSchema,
} from "@/lib/validators";
import {
  importAccountSchema,
  importTransactionSchema,
} from "@/lib/import/schemas";
import { mapAccountFromDb, insertAccount, updateAccount, fetchAccounts } from "@/services/accounts.service";
import { mapTransactionFromDb, insertTransaction, updateTransaction } from "@/services/transactions.service";
import { downloadAllFromCloud, syncAllToCloud } from "@/services/cloudSync.service";

const CARD_ID = "11111111-1111-4111-8111-111111111111";
const TX_ID = "22222222-2222-4222-8222-222222222222";

describe("schema v8 migration & sanitizers", () => {
  it("bumps schema version to 8", () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(8);
    expect(SCHEMA_VERSION).toBe(8);
  });

  it("migrates v7 -> v8 preserving fields, sanitizing metadata and adding reminder defaults", async () => {
    const v7 = {
      _meta: { schemaVersion: 7 },
      theme: "dark",
      accounts: [
        {
          id: CARD_ID,
          name: "Tarjeta Nu",
          type: "credit_card",
          initialBalance: -2500,
          customField: "keep-me",
          creditCard: {
            creditLimit: 20000,
            cutDay: 15,
            dueDay: 10,
            last4: "1234",
            cardNumber: "4111111111111111",
            cvv: "123",
          },
          investment: {
            annualRatePct: 12.5,
            liquidity: "term",
            compounding: "at_maturity",
            maturityDate: "2026-12-31",
            pan: "4111111111111111",
          },
        },
        {
          id: TX_ID,
          name: "Cuenta con tarjeta inválida",
          type: "credit_card",
          creditCard: { creditLimit: 1000, cutDay: 1, dueDay: 2, last4: "12" },
        },
      ],
      transactions: [],
    };

    const { data, result } = await migrateData(v7, {
      isNative: false,
      timestamp: new Date().toISOString(),
    });

    expect(result.success).toBe(true);
    expect(result.fromVersion).toBe(7);
    expect(result.toVersion).toBe(8);
    expect(data._meta.schemaVersion).toBe(8);
    expect(data.theme).toBe("dark");
    const card = data.accounts[0];
    expect(card.customField).toBe("keep-me");
    expect(card.initialBalance).toBe(-2500);
    expect(card.creditCard).toEqual({
      creditLimit: 20000,
      cutDay: 15,
      dueDay: 10,
      last4: "1234",
    });
    expect(card.creditCard.cardNumber).toBeUndefined();
    expect(card.creditCard.cvv).toBeUndefined();
    expect(card.investment?.annualRatePct).toBe(12.5);
    expect((card.investment as Record<string, unknown>).pan).toBeUndefined();
    expect(data.accounts[1].creditCard?.last4).toBeUndefined();
    expect(data.accounts[1].creditCard?.creditLimit).toBe(1000);
    expect(data.appSettings.notifications.creditCardReminders).toBe(true);
    expect(data.appSettings.notifications.creditCardUpcomingDays).toEqual([5, 2, 0]);
  });

  it("preserves explicit credit reminder preferences while migrating to v8", async () => {
    const { data } = await migrateData(
      {
        _meta: { schemaVersion: 7 },
        accounts: [],
        transactions: [],
        appSettings: {
          notifications: {
            creditCardReminders: false,
            creditCardUpcomingDays: [10, 3, 0],
          },
        },
      },
      { isNative: false, timestamp: new Date().toISOString() }
    );
    expect(data.appSettings.notifications.creditCardReminders).toBe(false);
    expect(data.appSettings.notifications.creditCardUpcomingDays).toEqual([10, 3, 0]);
  });

  it("sanitizes metadata in sanitizeMigratedData", () => {
    const sanitized = sanitizeMigratedData({
      accounts: [
        {
          id: CARD_ID,
          name: "Card",
          initialBalance: 0,
          creditCard: { creditLimit: 5000, cutDay: 5, dueDay: 10, last4: "9876", cvv: "999" },
        },
      ],
      transactions: [
        {
          id: TX_ID,
          installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
          isYield: true,
        },
      ],
    });
    expect(sanitized.accounts[0].creditCard).toEqual({
      creditLimit: 5000,
      cutDay: 5,
      dueDay: 10,
      last4: "9876",
    });
    expect(sanitized.transactions[0].installments.months).toBe(12);
    expect(sanitized.transactions[0].isYield).toBe(true);
  });

  it("clears creditCard.last4 on export when excludeBankDetails is enabled", () => {
    const account = {
      id: CARD_ID,
      name: "Tarjeta",
      type: "credit_card" as const,
      clabe: "123456789012345678",
      bank: "Nu",
      holderName: "Ana",
      creditCard: { creditLimit: 10000, cutDay: 15, dueDay: 10, last4: "4321" },
    };
    const sanitized = sanitizeAccountForExport(account, { excludeBankDetails: true });
    expect(sanitized.clabe).toBeUndefined();
    expect(sanitized.bank).toBeUndefined();
    expect(sanitized.holderName).toBeUndefined();
    expect(sanitized.creditCard).toEqual({
      creditLimit: 10000,
      cutDay: 15,
      dueDay: 10,
      last4: undefined,
    });
    expect(JSON.stringify(sanitized)).not.toContain("4321");
    const kept = sanitizeAccountForExport(account, { excludeBankDetails: false });
    expect(kept.creditCard?.last4).toBe("4321");
  });

  it("sanitizes notification prefs preserving reminder flag and sorted unique days 0..30", () => {
    const defaults = sanitizeNotificationPrefs(undefined);
    expect(defaults.creditCardReminders).toBe(true);
    expect(defaults.creditCardUpcomingDays).toEqual([5, 2, 0]);

    const sanitized = sanitizeNotificationPrefs({
      creditCardReminders: false,
      creditCardUpcomingDays: [0, 5, 5, 31, -1, 2.5, "3"],
    });
    expect(sanitized.creditCardReminders).toBe(false);
    expect(sanitized.creditCardUpcomingDays).toEqual([5, 3, 0]);

    const empty = sanitizeNotificationPrefs({ creditCardUpcomingDays: [] });
    expect(empty.creditCardUpcomingDays).toEqual([]);
  });

  it("sanitizeAccount supports credit_card and investment without keeping PAN/CVV", () => {
    const card = sanitizeAccount({
      id: CARD_ID,
      name: "Tarjeta",
      type: "credit_card",
      creditCard: { creditLimit: 8000, cutDay: 20, dueDay: 5, last4: "1111", pan: "4111111111111111" },
    });
    expect(card?.type).toBe("credit_card");
    expect(card?.creditCard).toEqual({ creditLimit: 8000, cutDay: 20, dueDay: 5, last4: "1111" });
    expect(JSON.stringify(card)).not.toContain("4111111111111111");

    const inv = sanitizeAccount({
      id: CARD_ID,
      name: "Cajita",
      type: "investment",
      initialBalance: 5000,
      investment: { annualRatePct: 150, liquidity: "term", compounding: "monthly" },
    });
    expect(inv?.type).toBe("investment");
    expect(inv?.investment?.annualRatePct).toBe(100);
  });

  it("sanitizeTx preserves valid installments/isYield and rejects malformed installments", () => {
    const valid = sanitizeTx({
      id: TX_ID,
      concept: "Compra MSI",
      amount: 1200,
      installments: {
        months: 12,
        totalAmount: 1200,
        alreadyPaidCount: 2,
        firstBillingMonth: "2026-06",
      },
      isYield: false,
    });
    expect(valid?.installments).toMatchObject({
      months: 12,
      totalAmount: 1200,
      alreadyPaidCount: 2,
      firstBillingMonth: "2026-06",
    });
    expect(valid?.isYield).toBe(false);

    const invalid = sanitizeTx({
      id: TX_ID,
      concept: "Compra mala",
      amount: 1200,
      installments: { months: 1, totalAmount: 1200, firstBillingMonth: "2026-13" },
      isYield: true,
    });
    expect(invalid?.installments).toBeUndefined();
    expect(invalid?.isYield).toBe(true);
  });
});

describe("Zod validators v8", () => {
  it("validates strict credit card, investment and installment metadata", () => {
    expect(
      creditCardMetaSchema.safeParse({ creditLimit: 20000, cutDay: 31, dueDay: 1, last4: "1234" }).success
    ).toBe(true);
    expect(
      creditCardMetaSchema.safeParse({ creditLimit: 20000, cutDay: 15, dueDay: 10, cardNumber: "4111111111111111" }).success
    ).toBe(false);
    expect(
      creditCardMetaSchema.safeParse({ creditLimit: 20000, cutDay: 15, dueDay: 10, cvv: "123" }).success
    ).toBe(false);
    expect(
      creditCardMetaSchema.safeParse({ creditLimit: 0, cutDay: 15, dueDay: 10 }).success
    ).toBe(false);
    expect(
      investmentMetaSchema.safeParse({ annualRatePct: 12.5, liquidity: "instant", compounding: "daily" }).success
    ).toBe(true);
    expect(
      investmentMetaSchema.safeParse({ annualRatePct: 101, liquidity: "instant", compounding: "daily" }).success
    ).toBe(false);
    expect(
      installmentMetaSchema.safeParse({ months: 3, totalAmount: 1000, firstBillingMonth: "2026-05" }).success
    ).toBe(true);
    expect(
      installmentMetaSchema.safeParse({ months: 3, totalAmount: 1000, alreadyPaidCount: 3, firstBillingMonth: "2026-05" }).success
    ).toBe(false);
    expect(
      installmentMetaSchema.safeParse({ months: 1, totalAmount: 1000, firstBillingMonth: "2026-05" }).success
    ).toBe(false);
    expect(
      installmentMetaSchema.safeParse({ months: 3, totalAmount: 1000, firstBillingMonth: "2026-13" }).success
    ).toBe(false);
  });

  it("accepts creditCard, investment, installments and isYield in domain schemas", () => {
    const account = accountSchema.safeParse({
      id: CARD_ID,
      name: "Tarjeta Nu",
      type: "credit_card",
      creditCard: { creditLimit: 15000, cutDay: 15, dueDay: 10, last4: "5555" },
    });
    expect(account.success).toBe(true);
    expect(
      accountSchema.safeParse({
        id: CARD_ID,
        name: "Tarjeta Nu",
        type: "credit_card",
        creditCard: { creditLimit: 15000, cutDay: 15, dueDay: 10, pan: "4111111111111111" },
      }).success
    ).toBe(false);
    expect(
      accountSchema.safeParse({
        id: CARD_ID,
        name: "Cajita",
        type: "investment",
        investment: { annualRatePct: 10, liquidity: "instant", compounding: "daily" },
      }).success
    ).toBe(true);

    const tx = transactionSchema.safeParse({
      id: TX_ID,
      type: "expense",
      category: "Compras",
      concept: "Compra MSI",
      amount: 1200,
      date: "2026-05-10",
      installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
      isYield: false,
    });
    expect(tx.success).toBe(true);
    expect(
      transactionSchema.safeParse({
        id: TX_ID,
        type: "expense",
        category: "Compras",
        concept: "Compra MSI",
        amount: 1200,
        date: "2026-05-10",
        installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06", cardNumber: "4111111111111111" },
      }).success
    ).toBe(false);

    expect(
      notificationPreferencesSchema.safeParse({
        creditCardReminders: true,
        creditCardUpcomingDays: [5, 2, 0],
      }).success
    ).toBe(false);
    const defaults = sanitizeNotificationPrefs(undefined);
    expect(
      notificationPreferencesSchema.safeParse({
        ...defaults,
        creditCardReminders: false,
        creditCardUpcomingDays: [5, 2, 0],
      }).success
    ).toBe(true);
  });

  it("import schemas accept v3 account/transaction fields and reject forbidden keys", () => {
    expect(
      importAccountSchema.safeParse({
        id: CARD_ID,
        name: "Tarjeta",
        type: "credit_card",
        creditCard: { creditLimit: 15000, cutDay: 15, dueDay: 10, last4: "5555" },
      }).success
    ).toBe(true);
    expect(
      importAccountSchema.safeParse({
        id: CARD_ID,
        name: "Cajita",
        type: "investment",
        investment: { annualRatePct: 10, liquidity: "instant", compounding: "daily" },
      }).success
    ).toBe(true);
    expect(
      importAccountSchema.safeParse({
        id: CARD_ID,
        name: "Tarjeta",
        type: "credit_card",
        creditCard: { creditLimit: 15000, cutDay: 15, dueDay: 10, cardNumber: "4111111111111111" },
      }).success
    ).toBe(false);
    expect(
      importAccountSchema.safeParse({
        id: CARD_ID,
        name: "Tarjeta",
        type: "credit_card",
        cvv: "123",
      }).success
    ).toBe(false);
    expect(
      importTransactionSchema.safeParse({
        id: TX_ID,
        type: "expense",
        concept: "Compra MSI",
        amount: 1200,
        date: "2026-05-10",
        installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
      }).success
    ).toBe(true);
    expect(
      importTransactionSchema.safeParse({
        id: TX_ID,
        type: "expense",
        concept: "Compra MSI",
        amount: 1200,
        date: "2026-05-10",
        installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06", cvv: "123" },
      }).success
    ).toBe(false);
  });
});

describe("Supabase service mappers & SQL contract", () => {
  beforeEach(() => {
    mocks.upserts.length = 0;
    mocks.updates.length = 0;
    mocks.selects.length = 0;
    for (const key of Object.keys(mocks.rowsByTable)) delete mocks.rowsByTable[key];
  });

  it("maps account and transaction rows in both directions", async () => {
    const card = {
      id: CARD_ID,
      name: "Tarjeta Nu",
      type: "credit_card" as const,
      initialBalance: -1000,
      creditCard: { creditLimit: 20000, cutDay: 15, dueDay: 10, last4: "1234" },
      investment: undefined,
    };
    const mapped = mapAccountFromDb({
      id: CARD_ID,
      name: "Tarjeta Nu",
      type: "credit_card",
      initial_balance: -1000,
      currency: null,
      denominations: null,
      clabe: null,
      bank: null,
      holder_name: null,
      credit_card_meta: card.creditCard,
      investment_meta: null,
    });
    expect(mapped.creditCard).toEqual(card.creditCard);
    expect(mapped.investment).toBeUndefined();

    const inv = { annualRatePct: 12, liquidity: "instant" as const, compounding: "daily" as const };
    const mappedInv = mapAccountFromDb({
      id: CARD_ID,
      name: "Cajita",
      type: "investment",
      initial_balance: 500,
      currency: null,
      denominations: null,
      clabe: null,
      bank: null,
      holder_name: null,
      credit_card_meta: null,
      investment_meta: inv,
    });
    expect(mappedInv.investment).toEqual(inv);

    const mappedTx = mapTransactionFromDb({
      id: TX_ID,
      type: "expense",
      category: "Compras",
      concept: "Compra MSI",
      amount: 1200,
      date: "2026-05-10",
      note: null,
      icon: null,
      payment_method: "card",
      fixed_id: null,
      account_id: CARD_ID,
      transfer_to_account_id: null,
      external_payee: null,
      receipt: null,
      installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
      is_yield: false,
    });
    expect(mappedTx.installments).toEqual({ months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" });
    expect(mappedTx.isYield).toBe(false);

    await insertAccount("user-1", card);
    await updateAccount("user-1", CARD_ID, { creditCard: card.creditCard });
    await insertTransaction("user-1", {
      id: TX_ID,
      type: "expense",
      category: "Compras",
      concept: "Compra MSI",
      amount: 1200,
      date: "2026-05-10",
      installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
      isYield: true,
    });
    await updateTransaction("user-1", TX_ID, { isYield: true });

    expect(mocks.upserts[0].payload.credit_card_meta).toEqual(card.creditCard);
    expect(mocks.upserts[0].payload.investment_meta).toBeNull();
    expect(mocks.updates[0].payload.credit_card_meta).toEqual(card.creditCard);
    expect(mocks.upserts[1].payload.installments).toEqual({
      months: 12,
      totalAmount: 1200,
      firstBillingMonth: "2026-06",
    });
    expect(mocks.upserts[1].payload.is_yield).toBe(true);
    expect(mocks.updates[1].payload.is_yield).toBe(true);
  });

  it("downloads and upserts the new columns in cloudSync", async () => {
    const cardMeta = { creditLimit: 20000, cutDay: 15, dueDay: 10, last4: "1234" };
    const invMeta = { annualRatePct: 12, liquidity: "instant", compounding: "daily" };
    mocks.rowsByTable.accounts = [
      {
        id: CARD_ID,
        name: "Tarjeta Nu",
        type: "credit_card",
        initial_balance: 0,
        currency: "MXN",
        denominations: [],
        clabe: null,
        bank: null,
        holder_name: null,
        credit_card_meta: cardMeta,
        investment_meta: invMeta,
      },
    ];
    mocks.rowsByTable.transactions_safe = [
      {
        id: TX_ID,
        type: "expense",
        category: "Compras",
        concept: "Compra MSI",
        amount: 1200,
        date: "2026-05-10",
        note: null,
        icon: null,
        payment_method: "card",
        fixed_id: null,
        account_id: CARD_ID,
        transfer_to_account_id: null,
        external_payee: null,
        receipt: null,
        installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
        is_yield: false,
      },
    ];

    const snapshot = await downloadAllFromCloud("user-1");
    expect(snapshot.accounts[0].creditCard).toEqual(cardMeta);
    expect(snapshot.accounts[0].investment).toEqual(invMeta);
    expect(snapshot.transactions[0].installments?.months).toBe(12);
    expect(snapshot.transactions[0].isYield).toBe(false);
    const accountsCols = mocks.selects.find((s) => s.table === "accounts")?.cols ?? "";
    const txCols = mocks.selects.find((s) => s.table === "transactions_safe")?.cols ?? "";
    expect(accountsCols).toContain("credit_card_meta");
    expect(accountsCols).toContain("investment_meta");
    expect(txCols).toContain("installments");
    expect(txCols).toContain("is_yield");

    mocks.upserts.length = 0;
    await syncAllToCloud({
      userId: "user-1",
      accounts: [
        {
          id: CARD_ID,
          name: "Tarjeta Nu",
          type: "credit_card",
          initialBalance: 0,
          creditCard: cardMeta,
        },
      ],
      transactions: [
        {
          id: TX_ID,
          type: "expense",
          category: "Compras",
          concept: "Compra MSI",
          amount: 1200,
          date: "2026-05-10",
          installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
          isYield: true,
        },
      ],
      fixedItems: [],
      goals: [],
      goalFolders: [],
      debts: [],
      theme: "light",
      profile: { name: "Ana", currency: "MXN" },
    });
    const accUpsert = mocks.upserts.find((u) => u.table === "accounts");
    const txUpsert = mocks.upserts.find((u) => u.table === "transactions");
    expect(accUpsert?.payload.credit_card_meta).toEqual(cardMeta);
    expect(accUpsert?.payload.investment_meta).toBeNull();
    expect(txUpsert?.payload.installments).toEqual({
      months: 12,
      totalAmount: 1200,
      firstBillingMonth: "2026-06",
    });
    expect(txUpsert?.payload.is_yield).toBe(true);

    await fetchAccounts("user-1");
    const fetchCols = mocks.selects[mocks.selects.length - 1]?.cols ?? "";
    expect(fetchCols).toContain("credit_card_meta");
    expect(fetchCols).toContain("investment_meta");
  });

  it("ships idempotent SQL migration and synchronized schema with hardened views", () => {
    const migration = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/20261219000000_credit_msi_investments.sql"),
      "utf8"
    );
    const schema = fs.readFileSync(path.resolve(process.cwd(), "supabase/schema.sql"), "utf8");

    for (const sql of [migration, schema]) {
      expect(sql).toMatch(/credit_card_meta\s+jsonb/);
      expect(sql).toMatch(/investment_meta\s+jsonb/);
      expect(sql).toMatch(/installments\s+jsonb/);
      expect(sql).toMatch(/is_yield\s+boolean\s+NOT NULL\s+DEFAULT\s+false/);
      expect(sql).toMatch(/NOT\s*\(credit_card_meta\s*\?\s*'cardNumber'\)/);
      expect(sql).toMatch(/NOT\s*\(credit_card_meta\s*\?\s*'pan'\)/);
      expect(sql).toMatch(/NOT\s*\(credit_card_meta\s*\?\s*'cvv'\)/);
      expect(sql).toMatch(/security_invoker\s*=\s*true,\s*security_barrier\s*=\s*true/);
      expect(sql).toMatch(/chk_transactions_installments/);
    }
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS/);
    expect(migration).toMatch(/DROP VIEW IF EXISTS public\.accounts_safe/);
    expect(migration).toMatch(/DROP VIEW IF EXISTS public\.transactions_safe/);
    expect(migration).toMatch(/GRANT SELECT ON public\.accounts_safe TO authenticated/);
    expect(migration).toMatch(/GRANT SELECT ON public\.transactions_safe TO authenticated/);
    expect(migration).toMatch(/chk_accounts_investment_meta/);
  });
});
