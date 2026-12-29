// What «Tarjetas» looks at, kept in the address: going back to it from a card finds it as it was.
import { useSearchParams } from 'react-router';
import type { QualityList, ScopeChoice } from '../model/cardQuality';

export function useQualityFilters() {
  const [params, setParams] = useSearchParams();
  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true });
  };
  const read = (name: string) => params.get(name) ?? '';
  const wanted: ScopeChoice = {
    course: read('course'),
    assessment: read('assessment'),
    unit: read('unit'),
  };
  const list: QualityList = params.get('list') === 'suspicious' ? 'suspicious' : 'hardest';
  return {
    wanted,
    setWanted: (choice: ScopeChoice) => change({ ...choice }),
    list,
    setList: (chosen: QualityList) => change({ list: chosen === 'hardest' ? '' : chosen }),
  };
}
