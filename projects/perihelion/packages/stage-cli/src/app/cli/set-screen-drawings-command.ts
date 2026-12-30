// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { DrawingName, SvgText } from '@microeinhundert/perihelion-remote-control';
import { Effect } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';

/**
 * What `set-screen-drawings` is given: the text of an SVG and the name to store it under.
 */
interface StoreFlags extends ConnectionFlags {
  readonly name: DrawingName;
  readonly svg: SvgText;
}

/**
 * Stores a drawing under a name.
 */
const setScreenDrawings = Effect.fn('setScreenDrawings')(function* ({ name, svg, webSocket }: StoreFlags) {
  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setScreenDrawings({
      drawings: [
        {
          name,
          svg,
        },
      ],
    });
  });

  yield* printProgrammed(`drawing ${name}`, answer);
});

/**
 * `remote set-screen-drawings`: stores an SVG for the LED panels under a name.
 */
export const setScreenDrawingsCommand = Command.make(
  'set-screen-drawings',
  {
    name: schemaFlag(Primitive.String, 'name', DrawingName).pipe(Flag.withDescription('The name: a letter, then letters, digits, spaces, - and _, 32 characters at most; one the desk holds takes the new drawing, and the panels that show it change with it')),
    svg: schemaFlag(Primitive.FileText, 'svg', SvgText).pipe(Flag.withDescription('The SVG file, from projects/perihelion/apps/stage or as a whole path; the stage names the line and the element of what it cannot draw')),
    webSocket: webSocketFlag,
  },
  setScreenDrawings,
).pipe(
  Command.withDescription(
    'Store an SVG under a name, which a layer of the generator drawing shows ({"name": "Mark", "generator": "drawing", "drawing": "Logo"}) and any layer takes as its mask ({"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo"}}); it stays until removed',
  ),
);
