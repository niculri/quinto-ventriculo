// The cards of a course or an assessment: notes by lecture and topic, filters with their counts, the viewer,
// «Practicar estas» and, in «Modo avanzado», Anki's table.

import { useSearchParams } from 'react-router';
import { Breadcrumbs } from '../../../shared/ui/Breadcrumbs';
import { page } from '../../../shared/ui/styles';
import { useTitle } from '../../../shared/hooks/useTitle';
import { deckCrumbs } from '../../catalog/model/tree';
import { gymkanaOrigin } from '../../catalog/model/gymkana';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { useAnkiTree } from '../../catalog/hooks/useAnkiTree';
import { cardsScope } from '../../catalog/model/scope';
import { CardsBody } from '../components/CardsBody';
import { CardsBodySkeleton } from '../components/CardsBodySkeleton';
import { cardsPageStrings } from './strings/CardsPage.strings';

export function CardsPage({ node }: { node: CourseDeckNode }) {
  const { catalog, tree } = useAnkiTree();
  const [search] = useSearchParams();
  const crumb = { label: cardsPageStrings.crumb };
  const gymkana = gymkanaOrigin(node, search);
  const scope = catalog.data ? cardsScope(catalog.data, node) : null;
  const title = node.depth === 2 && node.course ? node.course.name : node.label;
  useTitle(cardsPageStrings.pageTitle(title));
  return (
    <div className={page}>
      <Breadcrumbs items={gymkana ? gymkana.crumbs(crumb) : deckCrumbs(node, crumb)} />
      <h1 className="font-serif text-3xl font-semibold tracking-tight">
        {cardsPageStrings.pageTitle(title)}
      </h1>
      {scope && tree ? (
        <CardsBody key={node.id} scope={scope} tree={tree} />
      ) : (
        <CardsBodySkeleton />
      )}
    </div>
  );
}
