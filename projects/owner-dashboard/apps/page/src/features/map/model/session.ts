import { Function, Option, Schema } from 'effect';

import { DocumentIdSchema, type ReadDocument } from '#src/shared/model/document-store.ts';
import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * How many minutes such a session usually takes: from one to those of a week, since any other number is a slip.
 */
const UsualMinutes = Schema.Finite.check(
  Schema.isBetween({
    maximum: 10_080,
    minimum: 1,
  }),
);

/**
 * A session of an agent, as it is stored.
 */
export const SessionFieldsSchema = Schema.Struct({
  activeAt: readableKey(Schema.DateTimeUtcFromString),
  after: readableItems(DocumentIdSchema),
  doing: readableKey(Schema.NonEmptyString),
  engine: readableKey(Schema.Boolean),
  health: readableKey(Schema.String),
  healthNote: readableKey(Schema.NonEmptyString),
  lane: readableKey(Schema.String),
  links: readableItems(GithubReferenceSchema),
  note: readableKey(Schema.NonEmptyString),
  order: readableKey(Schema.Finite),
  startedAt: readableKey(Schema.DateTimeUtcFromString),
  state: readableKey(Schema.String),
  stream: readableKey(DocumentIdSchema),
  // oxlint-disable-next-line unicorn/no-thenable -- The stored name, and a session is never awaited.
  then: readableKey(Schema.NonEmptyString),
  title: readableKey(Schema.NonEmptyString),
  usual: readableKey(UsualMinutes),
});

/**
 * A session of an agent.
 */
export type Session = ReadDocument<typeof SessionFieldsSchema.Type>;

/**
 * Whether it is at work now.
 */
export const isWorking = ({ state }: Session): boolean => {
  return Option.contains(state, 'working');
};

/**
 * Whether it still has a place on the map. One whose state cannot be read waits.
 */
export const isPlanned = ({ state }: Session): boolean => {
  return !Option.contains(state, 'done');
};

/**
 * Whether it stands in the line of those that take the engine one after another.
 */
export const isInLine = ({ lane }: Session): boolean => {
  return Option.contains(lane, 'engine');
};

/**
 * Whether it has the engine now.
 */
export const hasEngine = ({ engine }: Session): boolean => {
  return Option.getOrElse(engine, Function.constFalse);
};

/**
 * What a session is called.
 */
export const sessionName = ({ title }: Session): string => {
  return Option.getOrElse(title, Function.constant('A session without a title'));
};
