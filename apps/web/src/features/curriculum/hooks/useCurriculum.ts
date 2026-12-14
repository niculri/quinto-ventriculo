// The degree's curriculum, read through the content API only when the catalog says there is one; `data` is null if it
// was taken off in between (the API's 404).
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../../shared/hooks/useApi';
import { curriculumQuery } from '../api/queries';

export function useCurriculum(wanted: boolean) {
  const api = useApi();
  return useQuery({ ...curriculumQuery(api), enabled: wanted });
}
