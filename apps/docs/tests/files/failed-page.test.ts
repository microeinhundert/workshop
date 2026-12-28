import { assert, describe, it } from '@effect/vitest';
import { RootProvider } from 'fumadocs-ui/provider/react-router';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoutesStub, Outlet } from 'react-router';

import { ErrorBoundary } from '#src/app/root.tsx';

/**
 * The page in place of one that failed, inside what the root layout puts around every page.
 */
const FailedPage = (): ReactElement => {
  return createElement(RootProvider, null, createElement(ErrorBoundary));
};

/**
 * The markup of the page a reader gets at an address whose page did not load.
 */
const failedAt = (address: string): string => {
  const Site = createRoutesStub([
    {
      Component: Outlet,
      ErrorBoundary: FailedPage,
      id: 'root',
      path: '*',
    },
  ]);

  return renderToStaticMarkup(
    createElement(Site, {
      hydrationData: {
        errors: {
          root: new Error('Failed to fetch dynamically imported module'),
        },
      },
      initialEntries: [address],
    }),
  );
};

describe('The page in place of one that failed', () => {
  it('links the address that did not load, without its fragment, to load it again', () => {
    const page = failedAt('/docs/guides?tab=npm#install');

    assert.match(page, /<a [^>]*href="\/docs\/guides\?tab=npm"[^>]*>Load it again<\/a>/u);
  });
});
