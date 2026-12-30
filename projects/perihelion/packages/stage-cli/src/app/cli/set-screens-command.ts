// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { CrossingBeats, Degrees, MOST_OVERRIDES, ScreenCrossingKind, ScreenCrossingStart, ScreenFit, ScreenFrame, ScreenOverride, ScreenPresetName, ScreenSurfaces } from '@microeinhundert/perihelion-remote-control';
import { Array, Effect, Option, Record, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { given } from '#src/app/cli/given-flag.ts';
import { jsonFlag } from '#src/app/cli/json-flag.ts';
import { layerFlag } from '#src/app/cli/layer-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { PANEL_FLAGS, type PanelRules, panelSelectionOf } from '#src/app/cli/selection-flags.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { fieldOf } from '#src/features/remote/model/programmer-targets.ts';
import { requireScreenUse, type ScreenPicture } from '#src/features/remote/model/screen-picture.ts';

/**
 * How the picture comes in, as its flags give it, written as the client's crossing with only the fields given.
 */
const Crossing = Schema.Struct({
  beats: given(CrossingBeats),
  kind: given(ScreenCrossingKind),
  start: given(ScreenCrossingStart),
});

/**
 * Writes how the picture comes in as the client's crossing; values the flags already read always write.
 */
const writeCrossing = Schema.encodeEffect(Crossing);

/**
 * Where and how the panels show the picture, as the flags give
 * it, written as the client's use with only the fields given.
 */
const Showing = Schema.Struct({
  fit: given(ScreenFit),
  frame: given(ScreenFrame),
  isBackFlipped: given(Schema.Boolean),
  isResynced: given(Schema.Boolean),
  phaseAcross: given(Degrees),
  surfaces: given(ScreenSurfaces),
});

/**
 * Writes where and how the panels show the picture; values the flags already read always write.
 */
const writeShowing = Schema.encodeEffect(Showing);

/**
 * What `set-screens` is given: the picture, what it changes in its layers, and the panels with how they show it.
 */
interface ScreensFlags extends ConnectionFlags, ScreenPicture {
  readonly crossing: typeof Crossing.Type;
  readonly overrides: readonly ScreenOverride[];
  readonly selection: PanelRules;
  readonly showing: typeof Showing.Type;
}

/**
 * Whether a crossing has a field, none given leaving it out of the use.
 */
const hasField = (crossing: typeof Crossing.Encoded) => {
  return !Record.isEmptyReadonlyRecord<string, unknown>({
    ...crossing,
  });
};

/**
 * Shows a picture on the LED panels the flags name.
 */
const setScreens = Effect.fn('setScreens')(function* ({ crossing, layers, overrides, preset, selection: rules, showing, webSocket }: ScreensFlags) {
  const written = yield* writeShowing(showing).pipe(Effect.orDie);
  const comesIn = yield* writeCrossing(crossing).pipe(Effect.orDie, Effect.map(Option.liftPredicate(hasField)));
  const selection = yield* panelSelectionOf(rules);

  const picture = {
    layers,
    preset,
  };

  const shownHow = {
    ...written,
    ...fieldOf('crossing', comesIn),
    ...fieldOf('overrides', Option.liftPredicate(overrides, Array.isReadonlyArrayNonEmpty)),
    ...fieldOf('selection', selection),
  };

  const use = yield* Effect.fromResult(requireScreenUse(picture, shownHow));

  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setScreens({
      uses: [use],
    });
  });

  yield* printProgrammed('screens', answer);
});

/**
 * `remote set-screens`: shows a picture on the LED panels, a stored one or one of its own.
 */
export const setScreensCommand = Command.make(
  'set-screens',
  {
    crossing: {
      beats: schemaFlag(Primitive.Finite, 'crossing-beats', CrossingBeats).pipe(Flag.withMetavar('beats'), Flag.optional, Flag.withDescription('How long the crossing takes, 0 to 64 beats; 4 where it is not given')),
      kind: wordFlag('crossing', ScreenCrossingKind.literals).pipe(
        Flag.optional,
        Flag.withDescription('How the picture comes in over the one before it: at once (cut, where it is not given), faded over it, through black, with an edge from the left, or with a circle from the centre'),
      ),
      start: wordFlag('crossing-start', ScreenCrossingStart.literals).pipe(Flag.optional, Flag.withDescription('When it begins: now, or on the next beat, bar (4 beats) or phrase (16)')),
    },
    layers: layerFlag(0),
    overrides: jsonFlag('override', ScreenOverride).pipe(
      Flag.between(0, MOST_OVERRIDES),
      Flag.withDescription('What to change in one layer of the picture, as JSON: the layer’s name with the fields to change ({"name": "Rings", "level": 0.5}); repeatable, 16 at most'),
    ),
    preset: schemaFlag(Primitive.String, 'preset', ScreenPresetName).pipe(Flag.optional, Flag.withDescription('The stored picture to show, by its name (set-screen-presets); the panels follow it when it is stored again')),
    selection: PANEL_FLAGS,
    showing: {
      fit: wordFlag('fit', ScreenFit.literals).pipe(Flag.optional, Flag.withDescription('How the picture stands in its frame: fill, where it is not given, fills it in the frame’s own proportions')),
      frame: wordFlag('frame', ScreenFrame.literals).pipe(Flag.optional, Flag.withDescription('One picture behind all the panels (canvas, where it is not given), or one on each (panel)')),
      isBackFlipped: Flag.Boolean('back-flipped').pipe(Flag.optional, Flag.withDescription('Whether the backs of the flown battens read the right way round, as they do where it is not given (--no-back-flipped: mirrored, as if the panel were clear)')),
      isResynced: Flag.Boolean('resynced').pipe(Flag.optional, Flag.withDescription('Start every cycle on the show’s clock again, where a layer the panels showed already would carry on')),
      phaseAcross: schemaFlag(Primitive.Finite, 'phase-across', Degrees).pipe(
        Flag.withMetavar('degrees'),
        Flag.optional,
        Flag.withDescription('How far the last panel runs behind the first in every cycle, the others spread between them; 360 sends one cycle across'),
      ),
      surfaces: wordFlag('surfaces', ScreenSurfaces.literals).pipe(Flag.optional, Flag.withDescription('The panels that show it, all 39 where it is not given')),
    },
    webSocket: webSocketFlag,
  },
  setScreens,
).pipe(Command.withDescription('Show a picture on the LED panels, a stored one (--preset) or one of 1 to 4 layers of its own (--layer), until released (release --channel screens); panels it does not name keep what they show'));
