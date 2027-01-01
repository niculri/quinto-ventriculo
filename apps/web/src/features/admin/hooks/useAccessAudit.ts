// Per-student 7-day material download summary and anomaly alerts for Administration → Uso (C12).
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../../shared/hooks/useApi';
import { accessAuditQuery } from '../api/queries';

export function useAccessAudit() {
  const api = useApi();
  return useQuery(accessAuditQuery(api));
}
