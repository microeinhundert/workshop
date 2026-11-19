import { Effect } from 'effect';
import { navigate } from 'remix/component';

/**
 * Navigates the page to another Studio location through the Remix runtime.
 */
export const navigateTo = (href: string) => {
  return Effect.promise(() => {
    return navigate(href);
  });
};
