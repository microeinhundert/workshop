import { Match, Option, Result, Schema, Struct } from 'effect';

import { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';
import { STATE_PUSH_TYPE } from '#src/shared/model/stage-object.ts';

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
 * How much of the state a push holds, by the words the stage writes: all its fields, or those that changed.
 */
export const WirePushExtent = Schema.Literals(['Whole', 'Changes']);

/**
 * What a push of the stage's state says.
 */
export const WireStatePush = Schema.Struct({
  extent: WirePushExtent,
  state: Schema.JsonObject,
}).pipe(
  Schema.encodeKeys({
    extent: 'Extent',
    state: 'State',
  }),
);

/**
 * What a push of the stage's state says, or why it cannot be read.
 */
export type StatePushRead = Result.Result<typeof WireStatePush.Type, RemoteAnswerUnreadable>;

/**
 * Reads a message of the state's type as what it says.
 */
const decodeStatePush = Schema.decodeUnknownResult(WireStatePush);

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
    onSuccess: ({ extent, state }) => {
      return Match.value(extent).pipe(
        Match.when('Whole', () => {
          return Option.some(Result.succeed(state));
        }),
        Match.when('Changes', () => {
          return Option.map(before, Result.map(Struct.assign(state)));
        }),
        Match.exhaustive,
      );
    },
  });
};
