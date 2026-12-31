import { Array, Option, Struct } from 'effect';

import type { FolderItem, SeenFile } from '#src/features/served-folder/model/folder-item.ts';

/**
 * What a look at a folder, or at one place in it, found.
 */
export interface FolderLook {
  readonly items: readonly FolderItem[];
  /**
   * Why something of the folder could not be read, a message for each.
   */
  readonly unreadable: readonly string[];
  /**
   * The files that are new or changed. They get their ID once they are
   * the same at the next look, since they may still be written until then.
   */
  readonly unsettled: readonly SeenFile[];
}

/**
 * A look that found nothing.
 */
export const NOTHING_FOUND: FolderLook = {
  items: [],
  unreadable: [],
  unsettled: [],
};

/**
 * What several looks found, as one.
 */
export const together = (looks: readonly FolderLook[]): FolderLook => {
  return {
    items: Array.flatMap(looks, Struct.get('items')),
    unreadable: Array.flatMap(looks, Struct.get('unreadable')),
    unsettled: Array.flatMap(looks, Struct.get('unsettled')),
  };
};

/**
 * The items a folder did not hold at the look before, one whose content changed included.
 */
export const newItems = (now: FolderLook, before: FolderLook) => {
  return Array.filter(now.items, ({ hash, name }) => {
    return !Array.some(before.items, (known) => {
      return known.hash === hash && known.name === name;
    });
  });
};

/**
 * Why something cannot be read that could be at the look before.
 */
export const newlyUnreadable = (now: FolderLook, before: FolderLook) => {
  return Array.difference(now.unreadable, before.unreadable);
};

/**
 * The Track that is served in place of another with the same sound, and so with the same
 * ID: the first of them. None for a Score, since two with one ID are the same document.
 */
export const servedInstead = ({ items }: FolderLook, { hash, kind, name }: FolderItem) => {
  if (kind !== 'Track') {
    return Option.none<FolderItem>();
  }

  return Array.findFirst(items, (item) => {
    return item.kind === kind && item.hash === hash;
  }).pipe(
    Option.filter((served) => {
      return served.name !== name;
    }),
  );
};
