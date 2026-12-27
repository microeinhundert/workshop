import { defineBrowserCommand } from '@vitest/browser-playwright';

import type { WindowPart } from '#src/shared/model/window-part.ts';

/**
 * A picture of a part of a story's window, as Base64 of a PNG. What moves in it stands at its start.
 */
export const pictureOfPart = defineBrowserCommand(async ({ iframe, page }, { height, width, x, y }: WindowPart) => {
  const frame = await iframe.owner().boundingBox();

  const picture = await page.screenshot({
    animations: 'disabled',
    clip: {
      height,
      width,
      x: x + (frame?.x ?? 0),
      y: y + (frame?.y ?? 0),
    },
  });

  return picture.toString('base64');
});

/**
 * What a screen reader is given of the page of a story: the roles, the names and the states, as Playwright writes them.
 */
export const accessibilityTree = defineBrowserCommand(({ iframe }) => {
  return iframe.locator('body').ariaSnapshot();
});
