import { createElement, type ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionManager } from "@/hooks/useSessionManager";
import { useAccountMutations } from "@/hooks/mutations/useAccountMutations";
import { useAuth } from "@/context/AuthContext";
import { processSyncQueue } from "@/lib/sync-engine";

const DEVICE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_DEVICE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REQUESTER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CLAIMED_SESSION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SESSION_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const USER_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

const mocks = vi.hoisted(() => {
  const channelHandlers: Record<
    string,
    (message: { payload?: unknown }) => void | Promise<void>
  > = {};

  const channelSend = vi.fn();
  const channelOn = vi.fn();
  const channelSubscribe = vi.fn();
  const channel = {
    on: channelOn,
    subscribe: channelSubscribe,
    send: channelSend,
  };

  channelOn.mockImplementation(
    (
      type: string,
      filter: { event?: string },
      handler: (message: { payload?: unknown }) => void | Promise<void>,
    ) => {
      if (type === "broadcast" && filter.event) {
        channelHandlers[filter.event] = handler;
      }
      return channel;
    },
  );
  channelSubscribe.mockImplementation(() => channel);

  const from = vi.fn();
  const mfaMock = vi.fn();
  const getUser = vi.fn();
  const supabase = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn().mockResolvedValue("ok"),
    from,
    auth: {
      mfa: { getAuthenticatorAssuranceLevel: mfaMock },
      getUser,
    },
  };
  const financeMerge = vi.fn();

  return {
    channel,
    channelHandlers,
    channelSend,
    channelOn,
    channelSubscribe,
    from,
    mfaMock,
    getUser,
    supabase,
    financeMerge,
  };
});

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: mocks.supabase,
  isSupabaseEnabled: true,
}));

vi.mock("@/lib/sync-engine", () => ({
  processSyncQueue: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/notifications", () => ({
  scheduleLocalNotification: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => false },
}));

vi.mock("@/store/finance-store", () => ({
  useFinance: {
    getState: () => ({
      appSettings: { notifications: { enabled: false } },
      mergeAccounts: mocks.financeMerge,
    }),
  },
}));

interface QueryOperation {
  method: string;
  args: unknown[];
}

interface RecordedQuery {
  table: string;
  operations: QueryOperation[];
}

interface FromOptions {
  insertResult?: { data: { id?: string } | null; error: unknown };
  verifiedResult?: { data: { id: string } | null; error: unknown };
  activeSessions?: Array<{
    id?: string;
    device_id: string;
    device_name?: string;
    created_at?: string;
  }>;
}

function createQueryChain(
  table: string,
  queries: RecordedQuery[],
  options: FromOptions,
): Record<string, unknown> {
  const operations: QueryOperation[] = [];
  queries.push({ table, operations });

  let action: "select" | "insert" | "update" | "delete" = "select";

  const resolveResult = () => {
    if (action === "insert") {
      return options.insertResult ?? { data: { id: SESSION_ID }, error: null };
    }
    if (action === "delete") {
      return { data: null, error: null };
    }
    if (action === "update") {
      return { data: null, error: null };
    }
    if (operations.some((operation) => operation.method === "maybeSingle")) {
      return options.verifiedResult ?? { data: null, error: null };
    }
    if (operations.some((operation) => operation.method === "order")) {
      return { data: options.activeSessions ?? [], error: null };
    }
    return { data: [], error: null };
  };

  const chain: Record<string, unknown> = {};
  const methods = [
    "select",
    "insert",
    "update",
    "delete",
    "eq",
    "neq",
    "gte",
    "lt",
    "in",
    "order",
  ];

  for (const method of methods) {
    chain[method] = (...args: unknown[]) => {
      operations.push({ method, args });
      if (method === "insert" || method === "update" || method === "delete") {
        action = method;
      }
      return chain;
    };
  }

  chain.maybeSingle = () => {
    operations.push({ method: "maybeSingle", args: [] });
    return Promise.resolve(resolveResult());
  };

  chain.then = (
    resolve: (value: unknown) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise.resolve(resolveResult()).then(resolve, reject);

  return chain;
}

function mockFrom(queries: RecordedQuery[], options: FromOptions = {}): void {
  mocks.from.mockImplementation((table: string) =>
    createQueryChain(table, queries, options),
  );
}

function setAuthSession(mfaRequired = false): void {
  vi.mocked(useAuth).mockReturnValue({
    session: { user: { id: USER_ID } },
    loading: false,
    mfaRequired,
  } as unknown as ReturnType<typeof useAuth>);
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("Session manager and account mutation security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mocks.channelHandlers).forEach((key) => {
      delete mocks.channelHandlers[key];
    });
    mocks.from.mockReset();
    mocks.channelSend.mockClear();
    mocks.mfaMock.mockReset();
    mocks.mfaMock.mockResolvedValue({
      data: { currentLevel: "aal2", nextLevel: "aal2" },
      error: null,
    });
    mocks.getUser.mockReset();
    mocks.getUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
    mocks.financeMerge.mockClear();
    vi.mocked(processSyncQueue).mockClear();

    localStorage.clear();
    localStorage.setItem("finance-pal-device-id", DEVICE_ID);
    setAuthSession(false);
  });

  it("ignores a forged takeover_request without a verified user_sessions row", async () => {
    const queries: RecordedQuery[] = [];
    mockFrom(queries, { verifiedResult: { data: null, error: null } });

    const { result } = renderHook(() => useSessionManager());

    await waitFor(() =>
      expect(
        queries.some((query) =>
          query.operations.some((operation) => operation.method === "insert"),
        ),
      ).toBe(true),
    );
    await flushPromises();

    const handler = mocks.channelHandlers.takeover_request;
    expect(handler).toBeDefined();
    const queriesBeforeBroadcast = queries.length;

    await act(async () => {
      await handler?.({
        payload: {
          targetDeviceId: DEVICE_ID,
          requesterId: REQUESTER_ID,
          claimedSessionId: CLAIMED_SESSION_ID,
        },
      });
    });

    expect(vi.mocked(processSyncQueue)).not.toHaveBeenCalled();
    expect(result.current.sessionState).toBe("active");

    const queriesAfterBroadcast = queries.slice(queriesBeforeBroadcast);
    expect(
      queriesAfterBroadcast.some((query) =>
        query.operations.some((operation) => operation.method === "delete"),
      ),
    ).toBe(false);
  });

  it("accepts a verified takeover_request, syncs, scopes deletion by user_id and pauses", async () => {
    const queries: RecordedQuery[] = [];
    mockFrom(queries, {
      verifiedResult: { data: { id: CLAIMED_SESSION_ID }, error: null },
    });

    const { result } = renderHook(() => useSessionManager());

    await waitFor(() =>
      expect(
        queries.some((query) =>
          query.operations.some((operation) => operation.method === "insert"),
        ),
      ).toBe(true),
    );
    await flushPromises();

    const handler = mocks.channelHandlers.takeover_request;
    expect(handler).toBeDefined();
    const queriesBeforeBroadcast = queries.length;

    await act(async () => {
      await handler?.({
        payload: {
          targetDeviceId: DEVICE_ID,
          requesterId: REQUESTER_ID,
          claimedSessionId: CLAIMED_SESSION_ID,
        },
      });
    });

    await waitFor(() => expect(result.current.sessionState).toBe("paused"));
    expect(vi.mocked(processSyncQueue)).toHaveBeenCalledTimes(1);
    expect(mocks.channelSend).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "broadcast",
        event: "takeover_ready",
        payload: expect.objectContaining({
          sourceDeviceId: DEVICE_ID,
          requesterId: REQUESTER_ID,
        }),
      }),
    );

    const deleteQuery = queries
      .slice(queriesBeforeBroadcast)
      .find(
        (query) =>
          query.table === "user_sessions" &&
          query.operations.some((operation) => operation.method === "delete"),
      );
    expect(deleteQuery).toBeDefined();
    expect(deleteQuery?.operations).toEqual(
      expect.arrayContaining([
        { method: "eq", args: ["id", SESSION_ID] },
        { method: "eq", args: ["user_id", USER_ID] },
      ]),
    );
  });

  it("aborts requestTakeover when MFA requires aal2 and current level is aal1", async () => {
    const queries: RecordedQuery[] = [];
    mockFrom(queries, {
      activeSessions: [{ device_id: OTHER_DEVICE_ID, device_name: "Laptop" }],
    });
    mocks.mfaMock.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal2" },
      error: null,
    });

    const { result } = renderHook(() => useSessionManager());

    await waitFor(() => expect(result.current.sessionState).toBe("pendingTakeover"));
    const queriesBeforeTakeover = queries.length;
    mocks.channelSend.mockClear();

    await act(async () => {
      await result.current.requestTakeover();
    });

    const takeoverQueries = queries.slice(queriesBeforeTakeover);
    expect(
      takeoverQueries.some((query) =>
        query.operations.some(
          (operation) =>
            operation.method === "insert" || operation.method === "delete",
        ),
      ),
    ).toBe(false);
    expect(mocks.channelSend).not.toHaveBeenCalledWith(
      expect.objectContaining({ event: "takeover_request" }),
    );
    expect(result.current.sessionState).toBe("pendingTakeover");
  });

  it("scopes mergeAccounts mutations by user_id on transactions and accounts", async () => {
    const queries: RecordedQuery[] = [];
    mockFrom(queries);

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useAccountMutations(), { wrapper });

    await act(async () => {
      await result.current.mergeAccounts.mutateAsync({
        fromIds: ["acc-1", "acc-2", "acc-3"],
        intoId: "acc-3",
      });
    });

    const accountUpdate = queries.find(
      (query) =>
        query.table === "transactions" &&
        query.operations.some(
          (operation) =>
            operation.method === "update" &&
            (operation.args[0] as Record<string, unknown>).account_id === "acc-3",
        ),
    );
    const transferUpdate = queries.find(
      (query) =>
        query.table === "transactions" &&
        query.operations.some(
          (operation) =>
            operation.method === "update" &&
            (operation.args[0] as Record<string, unknown>).transfer_to_account_id ===
              "acc-3",
        ),
    );
    const accountsDelete = queries.find(
      (query) =>
        query.table === "accounts" &&
        query.operations.some((operation) => operation.method === "delete"),
    );

    expect(accountUpdate?.operations).toEqual(
      expect.arrayContaining([
        { method: "eq", args: ["user_id", USER_ID] },
        { method: "in", args: ["account_id", ["acc-1", "acc-2"]] },
      ]),
    );
    expect(transferUpdate?.operations).toEqual(
      expect.arrayContaining([
        { method: "eq", args: ["user_id", USER_ID] },
        { method: "in", args: ["transfer_to_account_id", ["acc-1", "acc-2"]] },
      ]),
    );
    expect(accountsDelete?.operations).toEqual(
      expect.arrayContaining([
        { method: "eq", args: ["user_id", USER_ID] },
        { method: "in", args: ["id", ["acc-1", "acc-2"]] },
      ]),
    );
  });
});
