import type { SessionFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Function, Option } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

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
