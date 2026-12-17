// The first rows of the site's menu, always there: open, as rows with their name; folded, as icons.
import { GraduationCap, House, Images, Newspaper } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { paths } from '../../../shared/lib/paths';
import { appNavStrings } from './strings/AppNav.strings';

export type TopLink = { to: string; label: string; Icon: LucideIcon };

export const topLinks: readonly TopLink[] = [
  { to: paths.home, label: appNavStrings.home, Icon: House },
  { to: paths.courses, label: appNavStrings.career, Icon: GraduationCap },
  { to: paths.plates, label: appNavStrings.plates, Icon: Images },
  { to: paths.news, label: appNavStrings.news, Icon: Newspaper },
];
