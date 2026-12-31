import { Option, Schema } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';
import { readableKey } from '#src/shared/model/readable.ts';

/**
 * A session of an agent, as it is stored.
 */
export const SessionFieldsSchema = Schema.Struct({
  state: readableKey(Schema.String),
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
