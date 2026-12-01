import { RootProvider } from 'fumadocs-ui/provider/react-router';
import type { ReactElement, ReactNode } from 'react';
import { type LinkDescriptor, Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router';

import { SearchDialog } from '#src/shared/ui/search-dialog.tsx';

import APP_STYLESHEET from '#src/app/app.css?url';

/**
 * Props of {@link Layout}: the page of the current route.
 */
interface LayoutProps {
  readonly children: ReactNode;
}

/**
 * The stylesheet every page links: Tailwind and fumadocs' theme, with the classes the pages use.
 */
export const links = (): readonly LinkDescriptor[] => {
  return [
    {
      href: APP_STYLESHEET,
      rel: 'stylesheet',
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
      <body className="flex min-h-screen flex-col">
        <RootProvider
          search={{
            SearchDialog,
          }}
        >
          {children}
        </RootProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
};

/**
 * The root route: the page of the current route.
 */
const Root = (): ReactElement => {
  return <Outlet />;
};

export default Root;
