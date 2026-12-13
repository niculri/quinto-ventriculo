// The sections of «Administración» by group, in order, for its own menu and the site's; `/admin` opens the first one.
import {
  Bug,
  ChartColumn,
  EyeOff,
  Flag,
  GitCompareArrows,
  Layers,
  Megaphone,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { paths } from '../../shared/lib/paths';
import type { MenuGroup } from '../../shared/ui/SectionMenu';
import { OpenReportsBadge } from './components/reports/OpenReportsBadge';
import { sectionsStrings as s } from './strings/sections.strings';

export const ADMIN_GROUPS = [
  {
    title: s.general,
    sections: [
      { label: s.settings, to: paths.adminSite, icon: SlidersHorizontal },
      { label: s.usage, to: paths.adminUsage, icon: ChartColumn },
    ],
  },
  {
    title: s.content,
    sections: [
      { label: s.releases, to: paths.adminReleases, icon: GitCompareArrows },
      { label: s.announcements, to: paths.adminAnnouncements, icon: Megaphone },
      { label: s.unpublished, to: paths.adminUnpublished, icon: EyeOff },
    ],
  },
  {
    title: s.students,
    sections: [
      { label: s.reports, to: paths.adminReports, icon: Flag, Badge: OpenReportsBadge },
      { label: s.access, to: paths.adminAccess, icon: Users },
      { label: s.cards, to: paths.adminCards, icon: Layers },
    ],
  },
  {
    title: s.site,
    sections: [{ label: s.errors, to: paths.adminErrors, icon: Bug }],
  },
] as const satisfies readonly MenuGroup[];
