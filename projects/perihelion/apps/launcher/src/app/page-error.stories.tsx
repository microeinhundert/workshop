import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { fits } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, OPENING_WINDOW, SMALLEST_WINDOW, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { ErrorBoundary } from '#src/app/root.tsx';

/**
 * What stands in place of a page that could not be shown. It has no program behind it any more, so it says only what is
 * always true, and its button loads the Launcher anew.
 */
const meta = preview.meta({
  component: ErrorBoundary,
  globals: OPENING_WINDOW.globals,
  parameters: WINDOW_PARAMETERS,
  title: 'Screens/Page error',
});

/**
 * The page could not be shown.
 */
export const PageError = meta.story({
  name: 'Page error',
  tags: ['picture'],
});

PageError.test('leads back to the Launcher', async ({ canvas }) => {
  await expect(
    canvas.getByRole('link', {
      name: 'Show the Launcher again',
    }),
  ).toHaveAttribute('href', '/');
});

PageError.test('fits the smallest window', SMALLEST_WINDOW, ({ canvasElement }) => {
  return fits({
    canvasElement,
  });
});

PageError.test('fits the largest window', LARGEST_WINDOW, ({ canvasElement }) => {
  return fits({
    canvasElement,
  });
});
