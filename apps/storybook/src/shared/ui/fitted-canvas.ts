import { createElement, type ReactElement, type ReactNode, useCallback } from 'react';

import { fitFrames } from '#src/shared/lib/fitted-frames.ts';

/**
 * Props of {@link FittedCanvas}: Storybook's own canvas.
 */
interface FittedCanvasProps {
  readonly children?: ReactNode;
}

/**
 * Storybook's canvas, in which a story with a window size of its own is shown whole. Storybook itself takes height from
 * such a story where the browser's window is low, so a reader would see a window that does not exist.
 */
export const FittedCanvas = ({ children }: FittedCanvasProps): ReactElement => {
  const ref = useCallback((element: HTMLDivElement) => {
    return fitFrames(element);
  }, []);

  // Storybook's compiler of its own window knows JSX only with a React in scope.
  return createElement(
    'div',
    {
      className: 'fitted-canvas',
      ref,
    },
    children,
  );
};
