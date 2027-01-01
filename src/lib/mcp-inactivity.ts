import type { McpInactivityTimeoutDays, McpOAuthGrant } from '@/services/mcpConnectors.service';

export interface McpInactivityOption {
  days: McpInactivityTimeoutDays;
  label: string;
  sublabel: string;
  recommended?: boolean;
}

export const MCP_INACTIVITY_OPTIONS: ReadonlyArray<McpInactivityOption> = [
  { days: 1, label: '1 día', sublabel: '24 h sin uso · Temporal' },
  { days: 7, label: '1 semana', sublabel: '7 días sin uso', recommended: true },
  { days: 30, label: '1 mes', sublabel: '30 días sin uso · Continuo' },
];

export const MCP_INACTIVITY_LABELS: Record<McpInactivityTimeoutDays, string> = {
  1: '1 día',
  7: '7 días',
  30: '30 días',
};

export function formatInactivityExpiry(
  grant: Pick<McpOAuthGrant, 'inactivity_timeout_days' | 'last_used_at' | 'created_at'>,
): string {
  const ref = grant.last_used_at ?? grant.created_at;
  const refMs = Date.parse(ref);
  if (!Number.isFinite(refMs)) {
    return `Inactividad: ${MCP_INACTIVITY_LABELS[grant.inactivity_timeout_days]}`;
  }
  const expiry = new Date(refMs + grant.inactivity_timeout_days * 86_400_000);
  try {
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(expiry);
  } catch {
    return expiry.toISOString();
  }
}
