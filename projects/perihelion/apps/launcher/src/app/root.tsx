import type { ReactElement, ReactNode } from 'react';
import { type LinkDescriptor, Links, Meta, type MetaDescriptor, Outlet, Scripts } from 'react-router';

import { TroubleIcon } from '#src/shared/ui/icons.tsx';
import { StagePicture } from '#src/shared/ui/stage-picture.tsx';
import { WindowName } from '#src/shared/ui/window-name.tsx';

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
      <StagePicture light="out" lit={0} />
      <WindowName />
      <div className="line" />
      <div className="panel">
        <div className="panel-sign" data-sign="trouble">
          <TroubleIcon />
        </div>
        <div className="panel-head">
          <h1>The Launcher couldn’t show this</h1>
        </div>
        <p className="panel-text">Something in the Launcher went wrong. The Stage and what has been downloaded are not affected.</p>
        <div className="panel-line" />
        <div className="panel-controls">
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
