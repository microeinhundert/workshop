// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Rate, StageTransport, TransportSeconds } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What the flags say about the transport, written as the client's command with only what they name.
 */
const TransportChoice = Schema.Struct({
  isPlaying: Schema.toType(StageTransport.fields.isPlaying),
  rate: given(Rate),
  seconds: given(TransportSeconds),
});

/**
 * Writes what the flags say as the client's command.
 */
const transportOf = Schema.encodeEffect(TransportChoice);

/**
 * What the transport did, as a person reads it.
 */
const transportLine = ({ isPlaying, seconds }: typeof TransportChoice.Type) => {
  if (Option.isSome(seconds)) {
    return `moved to ${seconds.value} s`;
  }

  if (isPlaying) {
    return 'playing on';
  }

  return 'held where it stands';
};

/**
 * Holds the transport or plays it on, where it stands or from a moment of the Score.
 */
const setTransport = Effect.fn('setTransport')(function* ({ webSocket, ...choice }: ConnectionFlags & typeof TransportChoice.Type) {
  const command = yield* transportOf(choice).pipe(Effect.orDie);

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setTransport(command);
  });
  yield* Console.log(transportLine(choice));
});

/**
 * `remote set-transport`: holds the transport or plays it on, where it stands or from a moment.
 */
export const setTransportCommand = Command.make(
  'set-transport',
  {
    isPlaying: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Play on instead of holding')),
    rate: schemaFlag(Primitive.Finite, 'rate', Rate).pipe(Flag.optional, Flag.withDescription('How fast the Show plays, a multiple of real time, 0 to 8; 1 plays the Score at 128 BPM. The rate stays as it is where none is given')),
    seconds: schemaFlag(Primitive.Finite, 'time', TransportSeconds).pipe(
      Flag.optional,
      Flag.withMetavar('seconds'),
      Flag.withDescription(
        'The moment of the Show to jump to, in seconds; one outside the built-in Show is wrapped into its loop, and one past the end of a Show with a Track is its end. A jump ends an Opening that plays. The transport stays where it is where none is given, in the Opening or in the Show, and --playing starts a Show that is over again',
      ),
    ),
    webSocket: webSocketFlag,
  },
  setTransport,
).pipe(Command.withDescription('Hold the transport, or play it on with --playing, where it stands or from a moment of the Score'));
