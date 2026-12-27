import type { ReactElement } from 'react';

/**
 * The name of the app, where a window has its title: the window is moved by it.
 */
export const WindowName = (): ReactElement => {
  return <p className="window-name">Perihelion</p>;
};
