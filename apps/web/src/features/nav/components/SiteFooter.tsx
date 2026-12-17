// The footer of every page, also the public ones: the site's links (help only with a session, about, reporting a
// problem) and the legal texts with the source code.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CONTACT_EMAIL } from '@qv/schema';
import { paths } from '../../../shared/lib/paths';
import { useSession } from '../../session/context';
import { LogoMark } from '../../../shared/ui/Logo';
import { CREDITS, SOURCE_CODE_URL } from '../../../shared/ui/credits';
import { sharedStrings } from '../../../shared/strings/shared.strings';
import { siteFooterStrings } from './strings/SiteFooter.strings';

/** A footer link: at least 44 px tall on the phone, where it is touched (WCAG 2.5.5); a line of text on wider screens. */
const linkClass = 'inline-flex min-h-11 items-center hover:text-ink sm:min-h-0';

export function SiteFooter({
  variant = 'app',
  hidden = false,
}: {
  variant?: 'app' | 'landing';
  hidden?: boolean;
}) {
  const { state } = useSession();
  const signedIn = state.status === 'signed-in';
  const landing = variant === 'landing';

  const links = <FooterLinks signedIn={signedIn} />;
  if (!landing) {
    // One line as tall as the menu's bottom bar beside it: the name and its author on the left, the links on the right.
    return (
      <footer
        id="site-footer"
        className={`border-t border-border bg-chrome ${hidden ? 'hidden' : ''}`}
      >
        <div className="flex flex-col gap-2 px-4 py-4 text-xs text-muted sm:min-h-14 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-8 sm:px-5 sm:py-2 lg:px-8">
          <p>
            {sharedStrings.siteName} · {CREDITS}
          </p>
          <div className="flex flex-wrap gap-x-4">{links}</div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <LogoMark className="size-6" />
          <p>
            {sharedStrings.siteName} · {siteFooterStrings.footer.siteLine} · {CREDITS}
          </p>
        </div>
        <div className="flex flex-wrap justify-between gap-x-8 gap-y-1">{links}</div>
      </div>
    </footer>
  );
}

/** The site's links and the legal ones, with the source code. */
function FooterLinks({ signedIn }: { signedIn: boolean }) {
  const item = (key: string, node: ReactNode) => <li key={key}>{node}</li>;
  return (
    <>
      <nav aria-label={siteFooterStrings.footer.aboutTheSite}>
        <ul className="flex flex-wrap gap-x-4">
          {signedIn
            ? item(
                'help',
                <Link to={paths.help} className={linkClass}>
                  {siteFooterStrings.help}
                </Link>,
              )
            : null}
          {item(
            'about',
            <Link to={paths.about} className={linkClass}>
              {siteFooterStrings.footer.about}
            </Link>,
          )}
          {item(
            'report',
            <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
              {siteFooterStrings.footer.report}
            </a>,
          )}
        </ul>
      </nav>
      <nav aria-label={siteFooterStrings.footer.legal}>
        <ul className="flex flex-wrap gap-x-4">
          <li>
            <Link to={paths.privacy} className={linkClass}>
              {siteFooterStrings.footer.privacy}
            </Link>
          </li>
          <li>
            <Link to={paths.terms} className={linkClass}>
              {siteFooterStrings.footer.terms}
            </Link>
          </li>
          <li>
            <Link to={paths.licenses} className={linkClass}>
              {siteFooterStrings.footer.licenses}
            </Link>
          </li>
          <li>
            <a href={SOURCE_CODE_URL} className={linkClass}>
              {siteFooterStrings.footer.source}
            </a>
          </li>
        </ul>
      </nav>
    </>
  );
}
