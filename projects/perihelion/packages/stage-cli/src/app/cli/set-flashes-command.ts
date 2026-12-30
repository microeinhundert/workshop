// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Console, Effect, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * What the flags say about the flashes, written as the client's command with only what they name.
 */
const FlashesChoice = Schema.Struct({
  areSoftened: given(Schema.Boolean),
  isWarningGiven: given(Schema.Boolean),
});

/**
 * Writes what the flags say as the client's command.
 */
const flashesCommandOf = Schema.encodeEffect(FlashesChoice);

/**
 * Softens the flashes or lets them flash, says whether the viewer
 * has been warned of them, and prints how the stage has both then.
 */
const setFlashes = Effect.fn('setFlashes')(function* ({ webSocket, ...choice }: ConnectionFlags & typeof FlashesChoice.Type) {
  const command = yield* flashesCommandOf(choice).pipe(Effect.orDie);

  const { areFlashesSoftened, isFlashWarningGiven } = yield* onStage(webSocket, (stageRemote) => {
    return Effect.andThen(stageRemote.setFlashes(command), stageRemote.state);
  });

  yield* Console.log(`softened flashes: ${areFlashesSoftened ? 'on' : 'off'}`);
  yield* Console.log(`flash warning: ${isFlashWarningGiven ? 'given' : 'awaited'}`);
});

/**
 * `remote set-flashes`: softens the flashes for the viewer, and answers the flash warning in the viewer's place.
 */
export const setFlashesCommand = Command.make(
  'set-flashes',
  {
    areSoftened: Flag.Boolean('soften').pipe(Flag.optional, Flag.withDescription('Have the flashes swell to a glow and fade (--no-soften: let them flash); the stage keeps the choice for its next session')),
    isWarningGiven: Flag.Boolean('warned').pipe(
      Flag.optional,
      Flag.withDescription('Say that the viewer has been warned, which takes the stage’s flash warning down and lets the show that waited for it play (--no-warned: hold the show and warn the next viewer)'),
    ),
    webSocket: webSocketFlag,
  },
  setFlashes,
).pipe(Command.withDescription('Soften the flashes for a viewer sensitive to them and answer the flash warning, then print how the stage has both'));
