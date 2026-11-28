import { Effect } from 'effect';

/**
 * Places markup a server render wrote in the test document for as long as the scope lives, without hydrating it, and
 * succeeds with the element that holds it: for a view that draws an open popover or modal dialog, which happy-dom,
 * having no `showPopover`, cannot hydrate.
 */
export const placedServerMarkup = (html: string) => {
  return Effect.acquireRelease(
    Effect.sync(() => {
      const element = document.createElement('div');

      element.append(document.createRange().createContextualFragment(html));
      document.body.append(element);

      return element;
    }),
    (element) => {
      return Effect.sync(() => {
        element.remove();
      });
    },
  );
};
