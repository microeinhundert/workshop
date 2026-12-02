import type { Page } from '@playwright/test';
import { Array, MutableRef, pipe, String } from 'effect';

/**
 * How Chromium's console begins the line it logs for a response with an error status. A page under the capture's load
 * meets the Site's busy previews (503 past the codec permit's wait), whose images it loads again; the screenshots show
 * that they arrive, so a failed load is not an error of the page.
 */
const FAILED_LOAD = 'Failed to load resource:';

/**
 * The errors `page` throws or logs to the console from now on, collected as they happen, such as those of an entry
 * that runs twice and fails to hydrate; a console error names the address it came from.
 */
export const pageErrors = (page: Page) => {
  const errors = MutableRef.make<readonly string[]>([]);

  page.on('pageerror', (error) => {
    MutableRef.update(errors, Array.append(error.message));
  });
  page.on('console', (message) => {
    if (message.type() === 'error' && !pipe(message.text(), String.startsWith(FAILED_LOAD))) {
      MutableRef.update(errors, Array.append(`${message.text()} (${message.location().url})`));
    }
  });

  return errors;
};
