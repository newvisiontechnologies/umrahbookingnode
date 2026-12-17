import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

/** Read an API path with react-query; `reload()` refreshes it after an action. */
export function useApi<T = any>(path: string | null) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['api', path], queryFn: () => api<T>(path!), enabled: !!path });
  return { ...q, reload: () => qc.invalidateQueries({ queryKey: ['api'] }) };
}
