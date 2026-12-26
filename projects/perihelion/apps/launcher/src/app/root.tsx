import type { ReactElement, ReactNode } from 'react';
import { type LinkDescriptor, Links, Meta, type MetaDescriptor, Outlet, Scripts } from 'react-router';

import { StagePicture } from '#src/shared/ui/stage-picture.tsx';

import APP_STYLESHEET from '#src/app/app.css?url';

/**
 * Props of {@link Layout}: the page of the current route.
 */
interface LayoutProps {
  readonly children: ReactNode;
}

/**
 * The title of the window.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return [
    {
      title: 'Perihelion',
    },
  ];
};

/**
 * What the page links: its stylesheet.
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
 * The HTML document of the page.
 */
export const Layout = ({ children }: LayoutProps): ReactElement => {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
};

/**
 * What stands in place of a page that could not be shown, with the way back to the Launcher's own.
 */
export const ErrorBoundary = (): ReactElement => {
  return (
    <main className="relative isolate h-dvh">
      <StagePicture lit={0} />
      <div className="panel">
        <h1 className="text-xl font-semibold">The Launcher could not show this</h1>
        <div className="panel-words">
          <p>Something in the Launcher went wrong. The Stage and what has been downloaded are not affected.</p>
        </div>
        <div className="panel-actions">
          <a className="action action-main" href="/">
            Show the Launcher again
          </a>
        </div>
      </div>
    </main>
  );
};

/**
 * The root route: the page of the current route.
 */
const Root = (): ReactElement => {
  return <Outlet />;
};

export default Root;
