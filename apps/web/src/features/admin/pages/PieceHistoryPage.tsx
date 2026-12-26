// «Publicaciones» → «Historial»: only where the site publishes piece by piece.
import { NotFoundPage } from '../../../shared/ui/NotFoundPage';
import { useByPieces } from '../api/context';
import { HistoryList } from '../components/pieces/HistoryList';

export function PieceHistoryPage() {
  return useByPieces() ? <HistoryList /> : <NotFoundPage />;
}
