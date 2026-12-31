import { Array, Option, type Predicate, Struct } from 'effect';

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
 * What of the places is the music of a Track, one at most.
 */
export const musicOf = <Place extends ItemPlace>(places: readonly Place[], track: ItemPlace) => {
  return Array.filter(places, ({ kind, name }) => {
    return kind === 'Music' && name === `${track.name}/music.json`;
  });
};

/**
 * What a person has to know of an item beside its ID, nothing where it is served whole.
 */
const remarkOn = (look: FolderLook, item: FolderItem) => {
  const served = servedInstead(look, item);

  if (Option.isSome(served)) {
    return ` (not served: its sound is the same as that of ${served.value.name}, which is served with its own music.json)`;
  }

  if (Array.isReadonlyArrayNonEmpty(musicOf(look.unsettled, item))) {
    return ' (without its music.json, which is empty or still being written)';
  }

  return '';
};

/**
 * What a person reads of each Track and each Score: its ID,
 * by which a Stage is told to load it, and what of it is not served.
 */
const itemLines = (look: FolderLook) => {
  const named = Array.filter(look.items, hasOwnId);

  return Array.map(named, (item) => {
    return `${item.kind} ${item.hash} ${item.name}${remarkOn(look, item)}`;
  });
};

/**
 * The lines that did not hold at the look before: of an item that is new or changed, and
 * of a Track of which more or less is served than before.
 */
export const newLines = (now: FolderLook, before: FolderLook) => {
  return Array.difference(itemLines(now), itemLines(before));
};
