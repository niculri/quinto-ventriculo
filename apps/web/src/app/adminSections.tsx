// The routes of «Administración»: a page for each section, and the ones under «Publicaciones».
import { Navigate } from 'react-router';
import type { RouteObject } from 'react-router';
import { ADMIN_GROUPS } from '../features/admin';
import { page } from './page';

export const adminSections: RouteObject[] = [
  { index: true, element: <Navigate to={ADMIN_GROUPS[0].sections[0].to} replace /> },
  {
    path: 'releases',
    lazy: page(
      () => import('../features/admin/pages/PublicationsPage'),
      (m) => m.PublicationsPage,
    ),
  },
  {
    path: 'releases/history',
    lazy: page(
      () => import('../features/admin/pages/PieceHistoryPage'),
      (m) => m.PieceHistoryPage,
    ),
  },
  {
    path: 'releases/pieces/:id',
    lazy: page(
      () => import('../features/admin/pages/PiecePage'),
      (m) => m.PiecePage,
    ),
  },
  {
    path: 'reports',
    lazy: page(
      () => import('../features/admin/pages/ReportsPage'),
      (m) => m.ReportsPage,
    ),
  },
  {
    path: 'usage',
    lazy: page(
      () => import('../features/admin/pages/UsagePage'),
      (m) => m.UsagePage,
    ),
  },
  {
    path: 'errors',
    lazy: page(
      () => import('../features/admin/pages/ErrorsPage'),
      (m) => m.ErrorsPage,
    ),
  },
  {
    path: 'cards',
    lazy: page(
      () => import('../features/admin/pages/CardQualityPage'),
      (m) => m.CardQualityPage,
    ),
  },
  {
    path: 'access',
    lazy: page(
      () => import('../features/admin/pages/AccessPage'),
      (m) => m.AccessPage,
    ),
  },
  {
    path: 'site',
    lazy: page(
      () => import('../features/admin/pages/SitePage'),
      (m) => m.SitePage,
    ),
  },
  {
    path: 'announcements',
    lazy: page(
      () => import('../features/admin/pages/AnnouncementsPage'),
      (m) => m.AnnouncementsPage,
    ),
  },
  {
    path: 'unpublished',
    lazy: page(
      () => import('../features/admin/pages/UnpublishedPage'),
      (m) => m.UnpublishedPage,
    ),
  },
];
