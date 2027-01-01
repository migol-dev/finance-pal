import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const hoisted = vi.hoisted(() => ({
  getAalMock: vi.fn(),
  listFactorsMock: vi.fn(),
  challengeAndVerifyMock: vi.fn(),
  refreshSessionMock: vi.fn(),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    session: { access_token: 'jwt-test', user: { id: 'u1', email: 'test@example.com' } },
    user: { id: 'u1', email: 'test@example.com' },
    loading: false,
    mfaRequired: false,
    refreshSession: hoisted.refreshSessionMock,
    signOut: vi.fn(),
    checkMfaStatus: vi.fn(),
  }),
}));

vi.mock('@/lib/supabase', () => ({
  isSupabaseEnabled: true,
  supabase: {
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: hoisted.getAalMock,
        listFactors: hoisted.listFactorsMock,
        challengeAndVerify: hoisted.challengeAndVerifyMock,
      },
    },
  },
}));

import OAuthConsent from '@/pages/OAuthConsent';

const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../supabase/migrations/20270101000000_mcp_inactivity_expiration.sql',
);

describe('MCP configurable inactivity expiration (1 / 7 / 30 days)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.getAalMock.mockResolvedValue({ data: { currentLevel: 'aal1' } });
    hoisted.listFactorsMock.mockResolvedValue({ data: { all: [] } });
  });

  it('enforces PG17 security contract in 20270101000000_mcp_inactivity_expiration.sql', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
    const sqlNoComments = sql.replace(/--.*$/gm, '');
    expect(sqlNoComments).not.toMatch(/SET\s+(LOCAL\s+)?ROLE\b/i);
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS inactivity_timeout_days INTEGER NOT NULL DEFAULT 30');
    expect(sql).toContain('CHECK (inactivity_timeout_days IN (1, 7, 30))');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mcp_touch_and_assert_grant_active(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.mcp_guard_grant_update(');
    expect(sql).toContain("'inactivity_expired'");
    expect(sql).toContain('GRANT_EXPIRED_INACTIVITY');
    expect(sql).toContain('CANNOT_UNREVOKE_GRANT');
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.mcp_touch_and_assert_grant_active\(UUID\) FROM PUBLIC, anon, authenticated;/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.mcp_touch_and_assert_grant_active\(UUID\) TO service_role;/);
  });

  it('defaults OAuthConsent to 7 days and allows choosing 1 day or 30 days', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ redirectTo: 'https://claude.ai/api/mcp/auth_callback?code=ok&state=s1' }),
    });
    vi.stubGlobal('fetch', fetchSpy);

    const consentPath =
      '/oauth/consent?client_id=fp_claude&client_name=Claude&redirect_uri=' +
      encodeURIComponent('https://claude.ai/api/mcp/auth_callback') +
      '&state=s1&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256';

    render(
      <MemoryRouter initialEntries={[consentPath]}>
        <Routes>
          <Route path="*" element={<OAuthConsent />} />
        </Routes>
      </MemoryRouter>,
    );

    const radio1 = screen.getByRole('radio', { name: /1 día/i });
    const radio7 = screen.getByRole('radio', { name: /1 semana/i });
    const radio30 = screen.getByRole('radio', { name: /1 mes/i });

    expect(radio7).toHaveAttribute('aria-checked', 'true');
    expect(radio1).toHaveAttribute('aria-checked', 'false');
    expect(radio30).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(radio1);
    expect(radio1).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(/Expira tras 1 día de inactividad/i)).toBeInTheDocument();

    fireEvent.click(radio30);
    expect(radio30).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(/Expira tras 30 días de inactividad/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Autorizar conector/i })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /Autorizar conector/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
    const body = JSON.parse(String(fetchSpy.mock.calls[0][1].body)) as {
      inactivity_timeout_days: number;
    };
    expect(body.inactivity_timeout_days).toBe(30);
  });
});
