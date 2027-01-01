import { Array, Effect, Option, Record, Schema, Struct } from 'effect';

import { COLLECTION_FIELDS, type CollectionName } from '#src/features/collections/model/collection-fields.ts';
import { COLLECTION_RULES } from '#src/features/collections/model/collection-rules.ts';
import { givenFields } from '#src/features/collections/model/given-fields.ts';
import { isUntouchedTask } from '#src/features/collections/model/task-fields.ts';
import { IsExact } from '#src/shared/model/is-exact.ts';

/**
 * What a session wants to store.
 */
export interface Written {
  readonly collection: CollectionName;
  readonly fields: Schema.JsonObject;
  /**
   * Whether the document does not exist yet, so that all it needs has to come with it.
   */
  readonly isNew: boolean;
  /**
   * Whether the owner said so in their own words, though not on the page.
   */
  readonly isOwnerSaid: boolean;
}

/**
 * The names out of a list, as a sentence tells them; none where the list is empty.
 */
const named = (names: readonly string[], sentence: (names: string) => string) => {
  return Option.map(Option.liftPredicate(names, Array.isReadonlyArrayNonEmpty), (some) => {
    return sentence(Array.join(some, ', '));
  });
};

/**
 * Reads the fields of each collection, and says everything that is wrong with them at once.
 */
const READERS = Record.map(COLLECTION_FIELDS.entries, (schema) => {
  return Schema.decodeUnknownEffect(schema, {
    errors: 'all',
    onExcessProperty: 'error',
  });
});

/**
 * Everything that is wrong with the values, and each name that is not known; none where the page can read them.
 */
const unreadable = (collection: CollectionName, fields: Schema.JsonObject) => {
  return READERS[collection](fields).pipe(
    Effect.as(Option.none<string>()),
    Effect.catch(({ message }) => {
      return Effect.succeedSome(message);
    }),
    Effect.provideService(IsExact, true),
  );
};

/**
 * What is wrong with the fields a session wants to store, each as a sentence;
 * none where they can be stored. A field that is `null` is to go away.
 */
export const problemsOf = Effect.fnUntraced(function* ({ collection, fields, isNew, isOwnerSaid }: Written) {
  const { needed, ownerSays, ownerWrites } = COLLECTION_RULES[collection];
  const given = givenFields(fields);
  const removed = Array.difference(Struct.keys(fields), Struct.keys(given));
  const misread = yield* unreadable(collection, given);

  return Array.getSomes([
    misread,
    named(Array.intersection(Struct.keys(fields), ownerWrites), (some) => {
      return `Only the owner writes: ${some}`;
    }),
    named(isOwnerSaid || (isNew && isUntouchedTask(fields)) ? [] : Array.intersection(Struct.keys(fields), ownerSays), (some) => {
      return `Only the owner says, on the page or to you: ${some}. Where they told you so in their own words, add --owner-said`;
    }),
    named(isNew ? Array.difference(needed, Struct.keys(given)) : [], (some) => {
      return `A new document needs also: ${some}`;
    }),
    named(isNew ? [] : Array.intersection(removed, needed), (some) => {
      return `The page needs, so it cannot go away: ${some}`;
    }),
  ]);
});
