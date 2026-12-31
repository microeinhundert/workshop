import { type Effect, Schema } from 'effect';

import { DecisionFieldsSchema } from '#src/features/collections/model/decision-fields.ts';
import { LogFieldsSchema } from '#src/features/collections/model/log-fields.ts';
import { MergeFieldsSchema } from '#src/features/collections/model/merge-fields.ts';
import { SessionFieldsSchema } from '#src/features/collections/model/session-fields.ts';
import { StatusFieldsSchema } from '#src/features/collections/model/status-fields.ts';
import { StreamFieldsSchema } from '#src/features/collections/model/stream-fields.ts';
import { TaskFieldsSchema } from '#src/features/collections/model/task-fields.ts';

/**
 * What a writer of a collection is held to.
 */
interface CollectionRules {
  /**
   * What a document cannot do without, or the page has nothing to say about it.
   */
  readonly needed: readonly string[];
  /**
   * What the owner says in their own words too, in a chat or an issue, so a session may store it for them.
   */
  readonly ownerSays: readonly string[];
  /**
   * What the owner says on the page alone, which nobody else writes.
   */
  readonly ownerWrites: readonly string[];
  /**
   * Reads the fields, and fails on each that is not known.
   */
  readonly read: (fields: Schema.Json) => Effect.Effect<unknown, Schema.SchemaError>;
}

/**
 * Reads fields by their schema, and says everything that is wrong with them at once.
 */
const reading = <Fields, Stored>(schema: Schema.Codec<Fields, Stored>): CollectionRules['read'] => {
  const decode = Schema.decodeUnknownEffect(schema, {
    errors: 'all',
    onExcessProperty: 'error',
  });

  return (fields) => {
    return decode(fields);
  };
};

/**
 * The name of a collection.
 */
export const CollectionNameSchema = Schema.Literals(['decisions', 'log', 'merges', 'sessions', 'status', 'streams', 'tasks']);

/**
 * The name of a collection.
 */
export type CollectionName = typeof CollectionNameSchema.Type;

/**
 * Every collection of the page, by the name it is stored under.
 */
export const COLLECTION_RULES: { readonly [Name in CollectionName]: CollectionRules } = {
  decisions: {
    needed: ['at', 'text', 'why'],
    ownerSays: [],
    ownerWrites: ['objected', 'objectedAt'],
    read: reading(DecisionFieldsSchema),
  },
  log: {
    needed: ['at', 'text'],
    ownerSays: [],
    ownerWrites: [],
    read: reading(LogFieldsSchema),
  },
  merges: {
    needed: ['order', 'pullRequest', 'state', 'title'],
    ownerSays: [],
    ownerWrites: ['changedAt', 'ticked'],
    read: reading(MergeFieldsSchema),
  },
  sessions: {
    needed: ['order', 'state', 'title'],
    ownerSays: [],
    ownerWrites: [],
    read: reading(SessionFieldsSchema),
  },
  status: {
    needed: ['checkedAt'],
    ownerSays: [],
    ownerWrites: [],
    read: reading(StatusFieldsSchema),
  },
  streams: {
    needed: ['order', 'title'],
    ownerSays: [],
    ownerWrites: [],
    read: reading(StreamFieldsSchema),
  },
  tasks: {
    needed: ['group', 'order', 'title'],
    ownerSays: ['changedAt', 'status'],
    ownerWrites: [],
    read: reading(TaskFieldsSchema),
  },
};
