// The notice shown when a page crashes, instead of React Router's own; for example, a part of the web that a new
// version removed, which reloading fixes (by itself, the first time). It replaces the route that asks search engines not to index, so it asks too.
import { useEffect, useState } from 'react';
import { mayReload, reloadOnce } from '../lib/oldVersion';
import { paths } from '../lib/paths';
import { useRouteError } from 'react-router';
import { useNoIndex } from '../hooks/useNoIndex';
import { Notice } from './Notice';
import { button } from './styles';
import { routeErrorStrings } from './strings/RouteError.strings';
import { sharedStrings } from '../strings/shared.strings';

export function RouteError() {
  const error = useRouteError();
  const [reloading] = useState(() => mayReload(error));
  useNoIndex(true);
  useEffect(() => {
    console.error(error);
    if (reloading) reloadOnce();
  }, [error, reloading]);
  if (reloading) return null;
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Notice title={routeErrorStrings.routeError.title}>
        <p>{routeErrorStrings.routeError.body}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`${button.base} ${button.secondary}`}
          >
            {routeErrorStrings.routeError.reload}
          </button>
          <a href={paths.home} className={`${button.base} ${button.ghost}`}>
            {sharedStrings.backHome}
          </a>
        </div>
      </Notice>
    </div>
  );
}
