import type { COLLECTION_FIELDS, CollectionName } from '#src/features/collections/model/collection-fields.ts';

/**
 * What a writer of a collection is held to.
 */
interface CollectionRules<Field> {
  /**
   * What a document cannot do without, or the page has nothing to say about it.
   */
  readonly needed: readonly Field[];
  /**
   * What the owner says in their own words too, in a chat or an issue, so a session may store it for them.
   */
  readonly ownerSays: readonly Field[];
  /**
   * What the owner says on the page alone, which nobody else writes.
   */
  readonly ownerWrites: readonly Field[];
}

/**
 * The rules of every collection, which name its fields as they are stored.
 */
export const COLLECTION_RULES: { readonly [Name in CollectionName]: CollectionRules<keyof (typeof COLLECTION_FIELDS.entries)[Name]['fields']> } = {
  decisions: {
    needed: ['at', 'text', 'why'],
    ownerSays: [],
    ownerWrites: ['objected', 'objectedAt'],
  },
  log: {
    needed: ['at', 'text'],
    ownerSays: [],
    ownerWrites: [],
  },
  merges: {
    needed: ['order', 'pullRequest', 'state', 'title'],
    ownerSays: [],
    ownerWrites: ['changedAt', 'ticked'],
  },
  sessions: {
    needed: ['order', 'state', 'title'],
    ownerSays: [],
    ownerWrites: [],
  },
  status: {
    needed: ['checkedAt'],
    ownerSays: [],
    ownerWrites: [],
  },
  streams: {
    needed: ['order', 'title'],
    ownerSays: [],
    ownerWrites: [],
  },
  tasks: {
    needed: ['group', 'order', 'title'],
    ownerSays: ['changedAt', 'status'],
    ownerWrites: [],
  },
};
