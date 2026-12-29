// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { AnnouncementId, ArtistName, ShowStart } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Function, Option, Schema, Tuple } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What the flags say about the start of the Show, written as the client's command with only what they name.
 */
const StartChoice = Schema.Struct({
  announcement: given(AnnouncementId),
  artist: given(ArtistName),
  hasOpening: Schema.toType(ShowStart.fields.hasOpening),
});

/**
 * Writes what the flags say as the client's command.
 */
const showStartOf = Schema.encodeEffect(StartChoice);

/**
 * How the Show was started, as a person reads it.
 */
const startedLine = ({ artist, hasOpening }: typeof StartChoice.Type) => {
  if (!hasOpening) {
    return 'started the Show on its first beat';
  }

  return Option.match(artist, {
    onNone: Function.constant('started the Show with its Opening'),
    onSome: (name) => {
      return `started the Show with its Opening for ${name}`;
    },
  });
};

/**
 * Starts the Show from its beginning, with the Opening before it or without.
 */
const startShow = Effect.fn('startShow')(function* ({ webSocket, ...choice }: ConnectionFlags & typeof StartChoice.Type) {
  const command = yield* showStartOf(choice).pipe(Effect.orDie);

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.startShow(command);
  });
  yield* Console.log(startedLine(choice));
});

/**
 * `remote start-show`: starts the Show from its beginning.
 */
const startShowCommand = Command.make(
  'start-show',
  {
    announcement: schemaFlag(Primitive.String, 'announcement', AnnouncementId).pipe(
      Flag.optional,
      Flag.withMetavar('id'),
      Flag.withDescription('The announcement that goes with the Opening, by the ID the Launcher gives it, 64 digits from 0 to 9 and a to f; none where none is given, and with --no-opening'),
    ),
    artist: schemaFlag(Primitive.String, 'artist', ArtistName).pipe(
      Flag.optional,
      Flag.withMetavar('name'),
      Flag.withDescription(
        'Whose name the Opening shows on the LED wall, as it is written there, 1 to 120 characters; the Stage’s own name where none is given, and no name at all with --no-opening. Join a name that starts with a minus with =, as --artist=-M-',
      ),
    ),
    hasOpening: Flag.Boolean('opening').pipe(Flag.withDefault(true), Flag.withDescription('Play the Opening before the Show’s first beat (--no-opening: start on that beat)')),
    webSocket: webSocketFlag,
  },
  startShow,
).pipe(Command.withDescription('Start the Show from its beginning, with the Opening before it: 26 seconds that build to the artist’s name on the LED wall and the Show’s first beat'));

/**
 * Ends the Opening that plays.
 */
const skipOpening = Effect.fn('skipOpening')(function* ({ webSocket }: ConnectionFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.skipOpening;
  });
  yield* Console.log('skipped the Opening');
});

/**
 * `remote skip-opening`: ends the Opening that plays on the Show's first beat.
 */
const skipOpeningCommand = Command.make(
  'skip-opening',
  {
    webSocket: webSocketFlag,
  },
  skipOpening,
).pipe(Command.withDescription('End the Opening that plays: the Show’s first beat comes within a second. Changes nothing while the Show plays'));

/**
 * The commands that start the Show from its beginning.
 */
export const showStartCommands = Tuple.make(startShowCommand, skipOpeningCommand);
