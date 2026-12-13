// The sign-in of the landing page: Google's own button once it loads, ours (the redirect) while it loads or if it fails,
// in a box of fixed size so that nothing moves when one takes the other's place; the header's «Entrar» is a quiet link.
import type { GoogleButtonStyle, GoogleIdentity } from '../../session/api/googleIdentity';
import { useDarkMode } from '../../../shared/hooks/useDarkMode';
import { button, tapArea } from '../../../shared/ui/styles';
import type { GoogleButtonState } from '../hooks/useGoogleSignIn';
import { GoogleLogo } from './Art';
import { signInButtonsStrings as s } from './strings/SignInButtons.strings';

interface Props {
  google: GoogleButtonState;
  redirecting: boolean;
  onRedirect: () => void;
}

const HERO: GoogleButtonStyle = { size: 'large', text: 'signin_with', width: 260 };

/** Google draws its button again when the site's theme changes, in its light or dark version. */
function GoogleSlot({ google, style }: { google: GoogleIdentity; style: GoogleButtonStyle }) {
  const dark = useDarkMode();
  return (
    <div
      className="flex size-full items-center justify-start"
      ref={(el) => {
        if (el) google.renderButton(el, style, dark);
      }}
    />
  );
}

/** While Google's button loads or its account is entering, ours stays in its place, disabled. */
const waiting = (google: GoogleButtonState) =>
  google.status === 'loading' || google.status === 'entering';

export function HeroSignIn({ google, redirecting, onRedirect }: Props) {
  const label = google.status === 'entering' ? s.entering : redirecting ? s.opening : s.signIn;
  return (
    <div className="flex h-12 w-[260px] items-center">
      {google.status === 'ready' ? (
        <GoogleSlot key={google.attempt} google={google.google} style={HERO} />
      ) : (
        <button
          type="button"
          onClick={onRedirect}
          disabled={redirecting || waiting(google)}
          className={`${button.base} ${button.primary} h-12 w-full px-6 text-base`}
        >
          <GoogleLogo /> {label}
        </button>
      )}
    </div>
  );
}

/** The header's way in: the redirect, drawn as a link so that the hero's button is the page's one action. */
export function HeaderSignIn({ google, redirecting, onRedirect }: Props) {
  return (
    <button
      type="button"
      onClick={onRedirect}
      disabled={redirecting || waiting(google)}
      className={`${tapArea} rounded-sm text-sm font-medium text-brand hover:underline disabled:opacity-50`}
    >
      {s.enter}
    </button>
  );
}

/** The redirect, for when Google's window does not open; its line is kept, hidden, when the redirect is the button. */
export function OtherWay({ google, redirecting, onRedirect }: Props) {
  if (google.status === 'none') return null;
  return (
    <p className={`mt-3 text-sm text-muted ${google.status === 'failed' ? 'invisible' : ''}`}>
      {s.otherWayQuestion}
      <button
        type="button"
        onClick={onRedirect}
        disabled={redirecting}
        className="font-medium text-brand underline hover:text-brand-2 disabled:opacity-50"
      >
        {redirecting ? s.opening : s.otherWay}
      </button>
    </p>
  );
}
