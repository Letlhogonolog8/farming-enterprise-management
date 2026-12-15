// The open-alert count behind the bell and the menu badge, shared by every page.
import { QueryClient, useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

const KEY = 'open-alerts';

/** Unresolved alerts for the farm; 0 while loading, on failure, or without a farm. */
export function useOpenAlertCount(farmId: string | undefined): number {
  const { data } = useQuery({
    queryKey: [KEY, farmId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('alerts')
        .select('id', { count: 'exact', head: true })
        .eq('farm_id', farmId)
        .eq('is_resolved', false);
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!farmId,
  });
  return data ?? 0;
}

/** Call after alerts change so the badges follow. */
export const refreshOpenAlerts = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: [KEY] });
