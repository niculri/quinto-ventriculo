// «Publicaciones» → a piece: only where the site publishes piece by piece.
import { useParams } from 'react-router';
import { NotFoundPage } from '../../../shared/ui/NotFoundPage';
import { useByPieces } from '../api/context';
import { PieceVersions } from '../components/pieces/PieceVersions';

export function PiecePage() {
  const { id } = useParams();
  return useByPieces() ? <PieceVersions key={id} id={id!} /> : <NotFoundPage />;
}
