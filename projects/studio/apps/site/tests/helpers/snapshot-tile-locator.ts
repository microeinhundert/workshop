import { HtmlLocator } from '@effect/ui/html/testing';

/**
 * The tile of a snapshot in the gallery, by its title: the button that opens it.
 */
export const tileOf = (title: string) => {
  return HtmlLocator.role('button', {
    name: `Open ${title}`,
  });
};
