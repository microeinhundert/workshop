import { Array, type Predicate, Struct } from 'effect';

import type { FolderItem, ItemPlace, SeenFile } from '#src/features/served-folder/model/folder-item.ts';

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
 * A look that found an item.
 */
export const foundItem = (item: FolderItem): FolderLook => {
  return {
    ...NOTHING_FOUND,
    items: [item],
  };
};

/**
 * A look that found a file that may still be written.
 */
export const foundUnsettled = (seen: SeenFile): FolderLook => {
  return {
    ...NOTHING_FOUND,
    unsettled: [seen],
  };
};

/**
 * A look at places that could not be read, where what the look before found stays.
 */
export const foundUnreadable = ({ items, unsettled }: FolderLook, isThere: Predicate.Predicate<ItemPlace>, message: string): FolderLook => {
  return {
    items: Array.filter(items, isThere),
    unreadable: [message],
    unsettled: Array.filter(unsettled, isThere),
  };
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
 * Why something cannot be read that could be at the look before.
 */
export const newlyUnreadable = (now: FolderLook, before: FolderLook) => {
  return Array.difference(now.unreadable, before.unreadable);
};

/**
 * What a person reads of each item: its ID, by which a Stage is told to load it.
 */
const itemLines = ({ items }: FolderLook) => {
  return Array.map(items, ({ hash, kind, name }) => {
    return `${kind} ${hash} ${name}`;
  });
};

/**
 * The lines of the items that are new or changed since the look before.
 */
export const newLines = (now: FolderLook, before: FolderLook) => {
  return Array.difference(itemLines(now), itemLines(before));
};
