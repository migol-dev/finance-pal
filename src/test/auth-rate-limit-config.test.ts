import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CONFIG_PATH = path.resolve(__dirname, "../../supabase/config.toml");
const config = fs.readFileSync(CONFIG_PATH, "utf8");

function authRateLimitBlock(): string {
  const start = config.indexOf("[auth.rate_limit]");
  expect(start).toBeGreaterThan(-1);
  const nextSection = config.indexOf("\n[", start + 1);
  return config.slice(start, nextSection === -1 ? undefined : nextSection);
}

describe("Supabase Auth server-side rate limit configuration (SEC-008)", () => {
  it("enforces the 12-char password policy in Supabase Auth", () => {
    expect(config).toContain("minimum_password_length = 12");
    expect(config).toContain('password_requirements = "lower_upper_letters_digits"');
  });

  it("configures per-IP limits balanced for shared networks (Wi-Fi / CGNAT)", () => {
    const rateLimit = authRateLimitBlock();
    expect(rateLimit).toMatch(/^email_sent = 2$/m);
    expect(rateLimit).toMatch(/^token_refresh = 150$/m);
    expect(rateLimit).toMatch(/^sign_in_sign_ups = 15$/m);
    expect(rateLimit).toMatch(/^token_verifications = 10$/m);
  });

  it("does not enable CAPTCHA without frontend/provider keys", () => {
    expect(config).not.toMatch(/^\s*\[auth\.captcha\]/m);
  });
});
