// The account menu of the top bar: theme, options, the career's curriculum, the news, administration, help and signing out.
import { useId } from 'react';
import { fingerArea } from '../../../shared/ui/styles';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { paths } from '../../../shared/lib/paths';
import { CircleHelp, LogOut, Network, Newspaper, Settings, ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { OpenReportsBadge, useIsAdmin } from '../../admin';
import { useSession, useUser } from '../../session/context';
import { ThemePicker } from '../../../shared/ui/ThemePicker';
import { MenuRoot } from '../../../shared/ui/MenuRoot';
import { isAnswerScreen } from '../../../shared/ui/answerScreen';
import { SwitchTrack } from '../../../shared/ui/Switch';
import { firstName } from '../../../shared/lib/firstName';
import { initials } from '../../../shared/lib/initials';
import { useAdminMode } from '../../adminMode/adminMode';
import { userMenuStrings } from './strings/UserMenu.strings';
import { sectionBranchesStrings } from './strings/SectionBranches.strings';
import { siteFooterStrings } from './strings/SiteFooter.strings';

function Avatar({
  name,
  email,
  avatar,
}: {
  name: string | null;
  email: string;
  avatar: string | null;
}) {
  return avatar ? (
    <img
      src={avatar}
      alt=""
      referrerPolicy="no-referrer"
      className="size-8 rounded-full object-cover"
    />
  ) : (
    // The initials drawn by CSS: they are a picture of the person, and the name already says who it is.
    <span
      aria-hidden="true"
      data-initials={initials(name, email)}
      className="flex size-8 items-center justify-center rounded-full bg-brand text-xs font-semibold text-on-brand before:content-[attr(data-initials)]"
    />
  );
}

const item =
  'flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-ink outline-none data-[highlighted]:bg-surface-2';

/** A row that goes to a page. */
function PageItem({ to, label, Icon }: { to: string; label: string; Icon: LucideIcon }) {
  const navigate = useNavigate();
  return (
    <Menu.Item className={item} onSelect={() => void navigate(to)}>
      <Icon className="size-4 text-muted" aria-hidden="true" /> {label}
    </Menu.Item>
  );
}

export function UserMenu() {
  const user = useUser();
  const { signOut } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAdmin = useIsAdmin();
  const openReportsId = useId();
  const mode = useAdminMode();
  const showMode = mode.available && (isAdmin.data === true || mode.active);
  const first = firstName(user.name);

  return (
    <MenuRoot closeOnly={isAnswerScreen(pathname)}>
      <Menu.Trigger
        aria-label={first ? userMenuStrings.accountOf(first) : userMenuStrings.account}
        className={`${fingerArea} flex items-center gap-2.5 rounded-full py-0.5 pr-0.5 pl-3 text-sm font-medium text-ink ring-offset-2 ring-offset-bg transition hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand max-sm:pl-0.5`}
      >
        {first ? (
          <span className="hidden max-w-[12rem] truncate sm:block">
            {userMenuStrings.hello(first)}
          </span>
        ) : null}
        <Avatar name={user.name} email={user.email} avatar={user.avatar} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-soft"
        >
          <div className="px-2.5 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-semibold text-ink">
              {user.name ?? userMenuStrings.account}
            </p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <div className="px-2.5 pb-2">
            <ThemePicker />
          </div>
          <Menu.Separator className="my-1 h-px bg-border" />
          <PageItem to={paths.settings} label={sectionBranchesStrings.settings} Icon={Settings} />
          <PageItem to={paths.courses} label={userMenuStrings.career} Icon={Network} />
          <PageItem to={paths.news} label={userMenuStrings.news} Icon={Newspaper} />
          {isAdmin.data === true ? (
            <Menu.Item
              className={item}
              aria-describedby={openReportsId}
              onSelect={() => void navigate(paths.admin)}
            >
              <ShieldCheck className="size-4 text-muted" aria-hidden="true" />{' '}
              {sectionBranchesStrings.admin}
              <OpenReportsBadge descriptionId={openReportsId} />
            </Menu.Item>
          ) : null}
          {showMode ? (
            <Menu.CheckboxItem
              checked={mode.active}
              onCheckedChange={mode.set}
              className={`${item} justify-between gap-3`}
            >
              <span className="min-w-0">
                <span className="block">{userMenuStrings.mode.label}</span>
                <span className="block text-xs text-muted">
                  {mode.active ? userMenuStrings.mode.on : userMenuStrings.mode.off}
                </span>
              </span>
              <SwitchTrack checked={mode.active} />
            </Menu.CheckboxItem>
          ) : null}
          <PageItem to={paths.help} label={siteFooterStrings.help} Icon={CircleHelp} />
          <Menu.Item
            className={item}
            onSelect={() => void signOut().then(() => navigate(paths.landing()))}
          >
            <LogOut className="size-4 text-muted" aria-hidden="true" /> {userMenuStrings.signOut}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </MenuRoot>
  );
}
