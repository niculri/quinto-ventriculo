// The curriculum's place while it loads: about the height of the controls and of a map of seven rows.
import { Skeleton } from '../../../shared/ui/Loading';

export function CurriculumSkeleton() {
  return (
    <div className="mt-2">
      <Skeleton className="mb-6 h-6 w-96 max-w-full" />
      <Skeleton className="h-32" />
      <Skeleton className="mt-3 h-[53rem]" />
    </div>
  );
}
