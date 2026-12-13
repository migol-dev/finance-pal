import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { isSupabaseEnabled } from '@/lib/supabase';
import { financeKeys } from '@/lib/queryKeys';
import { fetchBudgets } from '@/services/budgets.service';
import { AppError, ErrorCodes } from '@/lib/app-error';
import type { Budget } from '@/lib/finance';

export function useBudgetsQuery(): UseQueryResult<Budget[], Error> {
  const { session, loading } = useAuth();
  const userId = session?.user?.id;

  return useQuery({
    queryKey: [...financeKeys.budgets(), userId],
    queryFn: () => {
      if (!userId) {
        throw new AppError(
          ErrorCodes.AUTH_NOT_AUTHENTICATED,
          'Cannot fetch budgets without session',
        );
      }
      return fetchBudgets(userId);
    },
    enabled: isSupabaseEnabled && !loading && !!session,
    staleTime: 1000 * 60 * 15,
  });
}
