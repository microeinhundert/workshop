// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Degrees, PitchDegrees, StageView, type ViewCommand, ViewZoom } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';

/**
 * Shows the stage from a View, turned, tilted and zoomed.
 */
const setView = Effect.fn('setView')(function* ({ webSocket, ...view }: ConnectionFlags & ViewCommand) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setView(view);
  });
  yield* Console.log(`showing ${view.view}`);
});

/**
 * `remote set-view`: shows the stage from a View, turned, tilted and zoomed.
 */
export const setViewCommand = Command.make(
  'set-view',
  {
    pitch: schemaFlag(Primitive.Finite, 'pitch', PitchDegrees).pipe(Flag.withDefault(PitchDegrees.make(0)), Flag.withDescription('Tilt added to the View, degrees from -75 to 70; positive looks up')),
    view: wordFlag('view', StageView.literals).pipe(Flag.withDescription('The View to watch from')),
    webSocket: webSocketFlag,
    yaw: schemaFlag(Primitive.Finite, 'yaw', Degrees).pipe(Flag.withDefault(Degrees.make(0)), Flag.withDescription('Turn added to the View, degrees about the vertical; positive turns left')),
    zoom: schemaFlag(Primitive.Finite, 'zoom', ViewZoom).pipe(Flag.withDefault(ViewZoom.make(1)), Flag.withDescription('The zoom, 1 to 7: it multiplies the focal length, so 2 shows half the height')),
  },
  setView,
).pipe(Command.withDescription('Show the stage from a View'));
