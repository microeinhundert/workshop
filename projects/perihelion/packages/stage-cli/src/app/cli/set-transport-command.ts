// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Rate, StageTransport, TrackIndex, TransportSeconds } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Function, Option, Schema } from 'effect';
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
  trackIndex: given(TrackIndex),
});

/**
 * Writes what the flags say as the client's command.
 */
const transportOf = Schema.encodeEffect(TransportChoice);

/**
 * What the transport did, as a person reads it.
 */
const transportLine = ({ isPlaying, seconds, trackIndex }: typeof TransportChoice.Type) => {
  if (Option.isSome(trackIndex)) {
    const moment = Option.getOrElse(seconds, Function.constant(0));

    return `asked for ${moment} s of the Track at ${trackIndex.value}: get-state says when it is there`;
  }

  if (Option.isSome(seconds)) {
    return `moved to ${seconds.value} s`;
  }

  if (isPlaying) {
    return 'playing on';
  }

  return 'held where it stands';
};

/**
 * Holds the transport or plays it on, where it stands or from a moment of a Track.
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
        'The moment to jump to, in seconds from the start of the Track; one outside the built-in Show is wrapped into its loop, and one past the end of a Track is its end. A jump ends an Opening that plays. Without it and --track-index the transport stays where it is, in the Opening or in the Show, and --playing starts a Show that is over again',
      ),
    ),
    trackIndex: schemaFlag(Primitive.Int, 'track-index', TrackIndex).pipe(
      Flag.optional,
      Flag.withMetavar('place'),
      Flag.withDescription('The Track of the Show to jump to, by its place in the list of load-show, counted from 0; its start where no --time is given. What plays goes on until that Track is ready'),
    ),
    webSocket: webSocketFlag,
  },
  setTransport,
).pipe(Command.withDescription('Hold the transport, or play it on with --playing, where it stands or from a moment of a Track'));
