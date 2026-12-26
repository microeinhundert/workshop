import { Option, Result, Schema, Struct } from 'effect';

import { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';
import { STATE_PUSH_TYPE, STATE_PUSH_WHOLE } from '#src/shared/model/stage-object.ts';

/**
 * Whether a pushed message is a push of the stage's state, by its type alone.
 */
const isStatePush = Schema.is(
  Schema.Struct({
    Type: Schema.Literal(STATE_PUSH_TYPE),
  }),
);

/**
 * Reads a pushed message as JSON, none where it is not.
 */
const decodeMessage = Schema.decodeOption(Schema.fromJsonString(Schema.Json));

/**
 * What a push of the stage's state says: its fields, all of them where it is whole and otherwise those that changed.
 */
const StatePush = Schema.Struct({
  isWhole: Schema.Boolean,
  state: Schema.JsonObject,
}).pipe(
  Schema.encodeKeys({
    isWhole: STATE_PUSH_WHOLE,
    state: 'State',
  }),
);

/**
 * What a push of the stage's state says, or why it cannot be read.
 */
export type StatePushRead = Result.Result<typeof StatePush.Type, RemoteAnswerUnreadable>;

/**
 * Reads a message of the state's type as what it says.
 */
const decodeStatePush = Schema.decodeUnknownResult(StatePush);

/**
 * A push of the state the client cannot read, for the reason given.
 */
export const pushUnreadable = ({ message }: Schema.SchemaError) => {
  return RemoteAnswerUnreadable.make({
    message: `The stage pushed a state the client cannot read: ${message}`,
  });
};

/**
 * What a pushed message says of the stage's state, a failure where it is of another shape, and none for any other
 * message the server pushes.
 */
export const statePushOf = (text: string) => {
  return decodeMessage(text).pipe(
    Option.filter(isStatePush),
    Option.map((message) => {
      return Result.mapError(decodeStatePush(message), pushUnreadable);
    }),
  );
};

/**
 * The stage's whole state as the pushes so far give it, by its fields on the wire, or why it cannot be read.
 */
export type PushedState = Result.Result<Schema.JsonObject, RemoteAnswerUnreadable>;

/**
 * The state after a push: the push's own where it is whole, and otherwise its fields laid over the state before, each
 * in place of the one it had. None where changes come with no state to lay them over.
 */
export const stateAfter = (before: Option.Option<PushedState>, push: StatePushRead): Option.Option<PushedState> => {
  return Result.match(push, {
    onFailure: (failure) => {
      return Option.some(Result.fail(failure));
    },
    onSuccess: ({ isWhole, state }) => {
      if (isWhole) {
        return Option.some(Result.succeed(state));
      }

      return Option.map(before, Result.map(Struct.assign(state)));
    },
  });
};
