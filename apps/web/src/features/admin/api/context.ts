// The administration repository (administrators and invitations): app/services.tsx provides it; the tests swap it.
import { createContext, use } from 'react';
import type { AdminRepository } from './repository';

export const AdminRepositoryContext = createContext<AdminRepository | null>(null);

/** Whether the site publishes piece by piece (AWS) or its whole draft at once. */
export const ByPiecesContext = createContext(false);

export const useByPieces = () => use(ByPiecesContext);

export function useAdminRepository(): AdminRepository {
  const admin = use(AdminRepositoryContext);
  if (admin === null) throw new Error('useAdminRepository outside <ServicesProvider>');
  return admin;
}
