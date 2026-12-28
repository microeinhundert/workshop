import { userEvent } from 'storybook/test';

import { isInTestBrowser } from '#src/shared/lib/test-browser.ts';

/**
 * Presses keys, written as Testing Library's `keyboard` takes them (`{Tab}`, `{ArrowRight}`, `a`). In a test they are
 * the browser's own, so what it does with a key by itself happens too: a slider moves, a link is followed. In a
 * reader's browser, where nothing can press a key, they are told to the page instead.
 */
export const pressKeys = async (keys: string): Promise<void> => {
  if (!isInTestBrowser()) {
    await userEvent.keyboard(keys);

    return;
  }

  const browser = await import('vitest/browser');

  await browser.userEvent.keyboard(keys);
};
