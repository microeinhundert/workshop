import { Predicate } from 'effect';
import { RootProvider } from 'fumadocs-ui/provider/react-router';
import type { ReactElement, ReactNode } from 'react';
import { isRouteErrorResponse, Link, type LinkDescriptor, Links, Meta, type MetaDescriptor, Outlet, Scripts, ScrollRestoration, useLocation, useRouteError } from 'react-router';
import { CONTRIBUTION } from 'virtual:docs-site';

import NotFoundPage from '#src/pages/not-found-page/not-found-page.tsx';
import { NOT_FOUND_TITLE, NOT_LOADED_TITLE } from '#src/shared/model/page-meta.ts';
import { MAIN_ACTION, MessagePage } from '#src/shared/ui/message-page.tsx';
import { PointerMark } from '#src/shared/ui/pointer-mark.tsx';
import { StaticSearchDialog } from '#src/shared/ui/search-dialog.tsx';

import APP_STYLESHEET from '#src/app/app.css?url';

/**
 * Props of {@link Layout}: the page of the current route.
 */
interface LayoutProps {
  readonly children: ReactNode;
}

/**
 * What the head of a page that failed reads: why it did, none where it did not.
 */
interface RootMetaArgs {
  readonly error?: unknown;
}

/**
 * Whether a page failed because its address has none: the browser asks for
 * the data of a docs page, and is answered that there is no such file.
 */
const isMissing = ({ error }: RootMetaArgs) => {
  return isRouteErrorResponse(error) && error.status === 404;
};

/**
 * The title of a page that failed; the page of the current route has its own.
 */
export const meta = ({ error }: RootMetaArgs): readonly MetaDescriptor[] => {
  if (Predicate.isUndefined(error)) {
    return [];
  }

  return [
    {
      title: isMissing({
        error,
      })
        ? NOT_FOUND_TITLE
        : NOT_LOADED_TITLE,
    },
  ];
};

/**
 * What every page links: the stylesheet (Tailwind and fumadocs' theme, with the classes the pages use) and the
 * project's logo mark as the favicon, inline, so no file has to be served for it.
 */
export const links = (): readonly LinkDescriptor[] => {
  return [
    {
      href: APP_STYLESHEET,
      rel: 'stylesheet',
    },
    {
      href: `data:image/svg+xml,${encodeURIComponent(CONTRIBUTION.brand.faviconSvg)}`,
      rel: 'icon',
      type: 'image/svg+xml',
    },
  ];
};

/**
 * The HTML document of every page, with fumadocs' provider (theme, search, links through React Router) around it.
 */
export const Layout = ({ children }: LayoutProps): ReactElement => {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <Meta />
        <Links />
      </head>
      <body className="flex min-h-dvh flex-col">
        <RootProvider
          search={{
            SearchDialog: StaticSearchDialog,
          }}
          theme={{
            // fumadocs would switch between light and dark at a bare `d`, which nothing on the page says and which who
            // speaks to the browser presses by chance (WCAG 2.1.4).
            hotKey: false,
          }}
        >
          {children}
        </RootProvider>
        <PointerMark />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
};

/**
 * What stands in place of a page that failed: the page for an address without
 * one, or a page that says it did not load, with the way to try again.
 */
export const ErrorBoundary = (): ReactElement => {
  const error = useRouteError();
  // Without the address's `#…`: with it, the browser would only scroll there.
  const { pathname, search } = useLocation();

  if (
    isMissing({
      error,
    })
  ) {
    return <NotFoundPage />;
  }

  return (
    <MessagePage text="Your connection may have dropped. Loading the page again usually helps." title="This page did not load">
      <Link
        className={MAIN_ACTION}
        reloadDocument
        to={{
          pathname,
          search,
        }}
      >
        Load it again
      </Link>
    </MessagePage>
  );
};

/**
 * The root route: the page of the current route.
 */
const Root = (): ReactElement => {
  return <Outlet />;
};

export default Root;
