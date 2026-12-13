// An assessment's notes in blocks (its weeks, or by kind), each note with its deck's cards for today.
import type { AssessmentWithNotes, CourseWithAssessments } from '@qv/schema';
import { card } from '../../../shared/ui/styles';
import { courseDeck } from '../../catalog/model/tree';
import type { AnkiTree } from '../../catalog/model/tree';
import { noteBlocks } from '../../catalog/model/catalog';
import { useDeck } from '../../decks/hooks/useDeck';
import { useDeckCounts } from '../../progress/hooks/useDeckCounts';
import { NoteRow } from './NoteRow';

export function NoteLists({
  course,
  assessment,
  tree,
}: {
  course: CourseWithAssessments;
  assessment: AssessmentWithNotes;
  tree: AnkiTree;
}) {
  const decks = courseDeck(tree, course.id);
  const deck = useDeck(decks?.id ?? '', decks !== null);
  const { counts } = useDeckCounts(deck.data);
  return (
    <>
      {noteBlocks(assessment.notes).map((block) => {
        const numbered = block.notes.some((n) => Boolean(n.header?.number ?? n.header?.baseFor));
        return (
          <div key={block.key} className="mt-8">
            <h2 className="mb-2.5 font-serif text-base font-semibold text-ink">{block.title}</h2>
            <ol className={`${card} divide-y divide-border overflow-hidden`}>
              {block.notes.map((n) => (
                <NoteRow
                  key={n.id}
                  course={course}
                  assessment={assessment}
                  note={n}
                  tree={tree}
                  counts={counts}
                  numbered={numbered}
                />
              ))}
            </ol>
          </div>
        );
      })}
    </>
  );
}
