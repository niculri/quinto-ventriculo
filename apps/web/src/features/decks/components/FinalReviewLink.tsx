// The way from an assessment's or week's page to its final review, waiting until something was seen.

import { Link } from 'react-router';
import { History } from 'lucide-react';
import { useApi } from '../../../shared/hooks/useApi';
import { paths } from '../../../shared/lib/paths';
import { countClick } from '../../usage/api/count';
import { preloadOnIntent } from '../../../shared/lib/preload';
import { button } from '../../../shared/ui/styles';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { finalReviewLinkStrings as s } from './strings/FinalReviewLink.strings';

export function FinalReviewLink({
  node,
  seen,
  reviewDays,
}: {
  node: CourseDeckNode;
  seen: number;
  reviewDays: boolean;
}) {
  const api = useApi();
  const className = `${button.base} ${
    reviewDays && seen > 0
      ? 'border border-brand bg-brand-soft px-4 py-2.5 text-brand'
      : button.secondary
  } order-2 sm:order-4 sm:ml-auto`;
  const content = (
    <>
      <History className="size-4" aria-hidden="true" /> {s.panel.finalReview}
    </>
  );
  return seen > 0 ? (
    <Link
      to={paths.deckReview(node.ref)}
      onClick={() => countClick(api, 'study.final_review')}
      className={className}
      {...preloadOnIntent('anki-review')}
    >
      {content}
    </Link>
  ) : (
    <button type="button" disabled className={className} title={s.panel.finalReviewWaits}>
      {content}
    </button>
  );
}
