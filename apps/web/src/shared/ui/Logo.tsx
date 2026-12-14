// The site's logo: a sagittal section of the brain with the «fifth ventricle» (cavum septi pellucidi) in the accent
// color and the cerebellum in its own turquoise, the same drawing as public/favicon.svg, and the site's name.
import { sharedStrings } from '../strings/shared.strings';
import { logoStrings } from './strings/Logo.strings';
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="14" className="fill-[#0f3d4c] dark:fill-[#1d5566]" />
      <g transform="translate(32 33) scale(1.08) translate(-32 -33)">
        {/* Cerebellum. */}
        <path
          d="M39.5 41 C43.5 36.5 53 37.5 55.5 42.5 C57.2 46.8 54 51.3 48.5 51.6 C43.2 51.9 39 47.8 39.5 41 Z"
          fill="#7fbcc7"
        />
        {/* Brainstem. */}
        <path
          d="M27.5 37.5 C30.5 43.5 34 50 37 56.8 L43.2 56.8 C41.6 52.5 40.6 48 40.8 43.5 C40.9 41 40.2 39.3 38.8 38 Z"
          fill="#c9dde0"
          stroke="#0f3d4c"
          strokeOpacity=".35"
          strokeWidth=".7"
        />
        {/* Cerebrum. */}
        <path
          d="M9 33 C8 21 19 10.5 33 10.5 C47 10.5 56.5 20 56.5 31.5 C56.5 36.5 54.5 39.5 50.5 40.5 C46 41.5 41 39 36 38.5 C31 38 27 39 22 40.5 C14 42 9.5 38.5 9 33 Z"
          fill="#e8f1f2"
        />
        {/* Corpus callosum and fornix. */}
        <path
          d="M20.5 33 C18.5 26 25 22.5 32 22.5 C39 22.5 44.5 24.5 44.5 30"
          fill="none"
          stroke="#3f8798"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M43.5 31.5 C38 29.5 31 29.5 27.5 34"
          fill="none"
          stroke="#3f8798"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* The fifth ventricle. */}
        <ellipse cx="30.5" cy="27.4" rx="5.6" ry="2.6" fill="#f2a65a" />
      </g>
    </svg>
  );
}

/**
 * `adminMode` marks the admin mode without moving anything: its text in the subtitle's cell (the subtitle stays
 * there, invisible, keeping its width) and a dot over the icon, since the phone has no subtitle.
 */
export function Logo({
  compact = false,
  tagline = false,
  adminMode = false,
}: {
  compact?: boolean;
  tagline?: boolean;
  adminMode?: boolean;
}) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="relative flex-none">
        <LogoMark />
        {adminMode ? (
          <span
            aria-hidden="true"
            data-admin-mode-mark=""
            className="absolute -right-1 -bottom-1 size-3.5 rounded-full bg-accent ring-2 ring-chrome"
          />
        ) : null}
      </span>
      <span className={compact ? 'max-sm:sr-only' : ''}>
        <span className="block font-serif text-read leading-none font-semibold tracking-tight text-ink md:whitespace-nowrap">
          {sharedStrings.siteName}
        </span>
        {tagline ? (
          // Drawn by CSS: the link already says where it goes, and the motto is not read on every page.
          <span className="mt-1 hidden lg:grid" aria-hidden="true">
            <span
              data-text={logoStrings.logo.motto}
              className={`col-start-1 row-start-1 font-serif text-meta leading-none text-muted italic before:content-[attr(data-text)] ${
                adminMode ? 'invisible' : ''
              }`}
            />
            {adminMode ? (
              <span
                data-text={logoStrings.logo.adminMode}
                className="col-start-1 row-start-1 text-xs leading-none font-semibold text-danger before:content-[attr(data-text)] dark:text-accent"
              />
            ) : null}
          </span>
        ) : null}
      </span>
    </span>
  );
}
