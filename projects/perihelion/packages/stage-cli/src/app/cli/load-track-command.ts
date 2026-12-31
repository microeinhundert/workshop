// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { MusicId, ScoreId, TrackId } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What the flags say about the Track, written as the client's command with only what they name.
 */
const TrackChoice = Schema.Struct({
  music: given(MusicId),
  score: given(ScoreId),
  track: Schema.toType(TrackId),
});

/**
 * Writes what the flags say as the client's command.
 */
const trackLoadOf = Schema.encodeEffect(TrackChoice);

/**
 * Has the stage fetch a Track, and a Score over it where one is named, and play the Show to it once it is there.
 */
const loadTrack = Effect.fn('loadTrack')(function* ({ webSocket, ...choice }: ConnectionFlags & typeof TrackChoice.Type) {
  const command = yield* trackLoadOf(choice).pipe(Effect.orDie);

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.loadTrack(command);
  });
  yield* Console.log(`asked for the Track ${choice.track}: get-state says when it is loaded`);
});

/**
 * `remote load-track`: has the stage fetch a Track by its ID and play the Show to it.
 */
export const loadTrackCommand = Command.make(
  'load-track',
  {
    music: schemaFlag(Primitive.String, 'music', MusicId).pipe(Flag.optional, Flag.withMetavar('id'), Flag.withDescription('The Track’s music, by the ID of its document. A Score needs it; without one the state only repeats it')),
    score: schemaFlag(Primitive.String, 'score', ScoreId).pipe(
      Flag.optional,
      Flag.withMetavar('id'),
      Flag.withDescription('The Score to play over the Track, by the ID of its document, together with --music. Without one the built-in Show plays. With the Track that plays already, the sound goes on and the lights change to the Score'),
    ),
    track: schemaFlag(Primitive.String, 'track', TrackId).pipe(Flag.withMetavar('id'), Flag.withDescription('The Track, by the ID of its sound, 64 digits from 0 to 9 and a to f, as unreal:game -- --serve prints it')),
    webSocket: webSocketFlag,
  },
  loadTrack,
).pipe(Command.withDescription('Have the Stage fetch a Track by its ID, and a Score over it, and play the Show to it once it is ready. What plays goes on until then'));
