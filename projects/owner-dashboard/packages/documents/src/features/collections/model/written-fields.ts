import { Array, Effect, Option, Predicate, type Schema, Struct } from 'effect';

import { COLLECTION_RULES, type CollectionName } from '#src/features/collections/model/collection-rules.ts';
import { givenFields } from '#src/features/collections/model/given-fields.ts';
import { IsExact } from '#src/shared/model/is-exact.ts';

/**
 * What a session wants to store.
 */
interface Written {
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
 * Whether a new document says only that the owner has not done it yet, which every task does at first.
 */
const isOpening = ({ fields, isNew }: Written) => {
  if (!isNew || Predicate.hasProperty(fields, 'changedAt')) {
    return false;
  }

  return fields.status === 'open';
};

/**
 * The names out of a list, as a sentence tells them; none where the list is empty.
 */
const named = (names: readonly string[], sentence: (names: string) => string) => {
  return Option.map(Option.liftPredicate(names, Array.isReadonlyArrayNonEmpty), (some) => {
    return sentence(Array.join(some, ', '));
  });
};

/**
 * What is wrong with the values, by their schemas; none where they can be read.
 */
const unreadable = (read: Effect.Effect<unknown, Schema.SchemaError>) => {
  return read.pipe(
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
export const problemsOf = Effect.fnUntraced(function* (written: Written) {
  const { collection, fields, isNew, isOwnerSaid } = written;
  const { needed, ownerSays, ownerWrites, read } = COLLECTION_RULES[collection];
  const given = givenFields(fields);
  const removed = Array.difference(Struct.keys(fields), Struct.keys(given));
  const misread = yield* unreadable(read(given));

  return Array.getSomes([
    misread,
    named(Array.intersection(Struct.keys(fields), ownerWrites), (some) => {
      return `Only the owner writes: ${some}`;
    }),
    named(isOwnerSaid || isOpening(written) ? [] : Array.intersection(Struct.keys(fields), ownerSays), (some) => {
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
