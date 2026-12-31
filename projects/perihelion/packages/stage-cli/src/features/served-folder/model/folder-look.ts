import { Array, Function, Option, type Predicate, Struct } from 'effect';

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
 * The Track that is served in place of another with the same sound, and so with the same
 * ID: the first of them. None for a Score, since two with one ID are the same document.
 */
const servedInstead = ({ items }: FolderLook, { hash, kind, name }: FolderItem) => {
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

/**
 * Whether something is a Track or a Score, which has an ID of its own, and not the music of a Track.
 */
const hasOwnId = ({ kind }: ItemPlace) => {
  return kind !== 'Music';
};

/**
 * Whether a folder holds a Track or a Score, one that is still written included.
 */
export const holdsAny = ({ items, unsettled }: FolderLook) => {
  return Array.some(items, hasOwnId) || Array.some(unsettled, hasOwnId);
};

/**
 * What a person reads of each Track and each Score: its ID,
 * by which a Stage is told to load it, or that it is not served.
 */
const itemLines = (look: FolderLook) => {
  const named = Array.filter(look.items, hasOwnId);

  return Array.map(named, (item) => {
    const line = `${item.kind} ${item.hash} ${item.name}`;

    return Option.match(servedInstead(look, item), {
      onNone: Function.constant(line),
      onSome: ({ name }) => {
        return `${line} (not served: its sound is the same as that of ${name}, which is served with its own music.json)`;
      },
    });
  });
};

/**
 * The lines that did not hold at the look before: of an item that is new or changed, and
 * of a Track that is served from now on, or no longer, since another has the same sound.
 */
export const newLines = (now: FolderLook, before: FolderLook) => {
  return Array.difference(itemLines(now), itemLines(before));
};
