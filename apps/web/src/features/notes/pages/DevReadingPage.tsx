// Development-only route: a made-up article with every block the converter makes (`?formulas`: one with formulas), for
// looking at and the e2e tests.
import { useSearchParams } from 'react-router';
import { NoteView } from '../components/NoteView';
import { useMathEngine } from '../hooks/useMathEngine';
import { mathSampleNote } from '../sample/mathSample';
import { sampleNote } from '../sample/sample';
import { useReadingFonts } from '../../../shared/lib/useReadingFonts';

export function DevReadingPage() {
  const [search] = useSearchParams();
  const note = search.has('formulas') ? mathSampleNote : sampleNote;
  const fonts = useReadingFonts('article');
  const math = useMathEngine(note.html);
  if (!fonts || !math.ready) return null;
  // Not a note of the catalog: «Seguir» on the home page keeps the last real one.
  return <NoteView note={note} location={null} remember={false} />;
}
