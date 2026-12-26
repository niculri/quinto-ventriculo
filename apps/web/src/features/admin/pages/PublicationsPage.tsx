// «Administración» → «Publicaciones»: what waits, piece by piece, or the whole draft where the site publishes it at once.
import { useByPieces } from '../api/context';
import { WaitingPieces } from '../components/pieces/WaitingPieces';
import { ReleasesPage } from './ReleasesPage';

export function PublicationsPage() {
  return useByPieces() ? <WaitingPieces /> : <ReleasesPage />;
}
