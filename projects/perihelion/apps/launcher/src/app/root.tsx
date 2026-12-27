import type { ReactElement, ReactNode } from 'react';
import { type LinkDescriptor, Links, Meta, type MetaDescriptor, Outlet, Scripts } from 'react-router';

import { StageName } from '#src/shared/ui/stage-name.tsx';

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
    <main>
      <StageName light="out" lit={1} />
      <div className="panel">
        <div className="panel-head">
          <h1>
            <span className="panel-line">The Launcher</span> <span className="panel-line">couldn’t show this</span>
          </h1>
        </div>
        <p className="panel-text">Something in the Launcher went wrong. The Stage and what has been downloaded are not affected.</p>
        <div className="panel-controls">
          <a className="action action-main" href="/">
            <span>Show the Launcher again</span>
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
