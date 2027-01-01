// Reads AWS monthly spend and forecast from Cost Explorer for Administration → Uso (QV-F012).
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../../shared/hooks/useApi';
import { awsCostsQuery } from '../api/queries';

export function useAwsCosts() {
  const api = useApi();
  return useQuery(awsCostsQuery(api));
}
