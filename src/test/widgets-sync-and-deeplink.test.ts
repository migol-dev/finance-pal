import { describe, expect, it } from "vitest";
import { parseWidgetDeepLink } from "@/lib/widgets";

describe("parseWidgetDeepLink", () => {
  it("accepts allowlisted widget routes and safe query params", () => {
    expect(
      parseWidgetDeepLink("app.financepal.com://widget/open?route=/metas&goalId=abc-123"),
    ).toEqual({ to: "/metas?goalId=abc-123" });

    expect(
      parseWidgetDeepLink("app.financepal.com://widget/open?route=/cuentas&grupo=credit"),
    ).toEqual({ to: "/cuentas?grupo=credit" });

    expect(
      parseWidgetDeepLink(
        "app.financepal.com://widget/open?route=/ajustes&seccion=widgets",
      ),
    ).toEqual({ to: "/ajustes?seccion=widgets" });

    expect(
      parseWidgetDeepLink(
        "app.financepal.com://widget/open?route=/&quickTx=expense",
      ),
    ).toEqual({ to: "/", quickTx: "expense" });
  });

  it("rejects untrusted schemes, hosts, paths, and routes", () => {
    expect(parseWidgetDeepLink("https://evil.com/widget/open?route=/")).toBeNull();
    expect(parseWidgetDeepLink("app.financepal.com://auth/callback?code=123")).toBeNull();
    expect(parseWidgetDeepLink("app.financepal.com://widget/evil?route=/")).toBeNull();
    expect(parseWidgetDeepLink("app.financepal.com://widget/open?route=/oauth/consent")).toBeNull();
    expect(parseWidgetDeepLink("app.financepal.com://widget/open?route=javascript:alert(1)")).toBeNull();
  });

  it("strips unsafe or unknown query params", () => {
    expect(
      parseWidgetDeepLink(
        "app.financepal.com://widget/open?route=/cuentas&grupo=evil&goalId=../bad&token=secret",
      ),
    ).toEqual({ to: "/cuentas" });
  });
});
