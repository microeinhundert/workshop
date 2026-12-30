// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { ChaseSpread, FlashRate, FlashSeconds, Level, SparkleDensity, StageColour, StrobeColumn, StrobeIndex, StrobeMode, StrobeRow, StrobeSegments, TailSeconds } from '@microeinhundert/perihelion-remote-control';
import { Effect, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { colourFlag } from '#src/app/cli/colour-flag.ts';
import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { requireStrobeEntry, type StrobeTarget } from '#src/features/remote/model/programmer-targets.ts';

/**
 * A strobe's light as its flags give it, written as the client's parameters with only the fields given.
 */
const StrobeLook = Schema.Struct({
  color: given(StageColour),
  density: given(SparkleDensity),
  flashSeconds: given(FlashSeconds),
  intensity: given(Level),
  mode: given(StrobeMode),
  plates: given(Level),
  rate: given(FlashRate),
  segments: given(StrobeSegments),
  spreadAcross: given(ChaseSpread),
  spreadAlong: given(ChaseSpread),
  tailSeconds: given(TailSeconds),
});

/**
 * Writes a strobe's light as the client's parameters.
 */
const strobeParameters = Schema.encodeEffect(StrobeLook);

/**
 * Programs the light of the strobes the flags name.
 */
const setStrobes = Effect.fn('setStrobes')(function* ({ column, index, row, webSocket, ...look }: ConnectionFlags & StrobeTarget & typeof StrobeLook.Type) {
  const parameters = yield* strobeParameters(look).pipe(Effect.orDie);

  const target = {
    column,
    index,
    row,
  };

  const entry = yield* Effect.fromResult(requireStrobeEntry(target, parameters));

  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setStrobes({
      strobes: [entry],
    });
  });

  yield* printProgrammed('strobes', answer);
});

/**
 * `remote set-strobes`: programs the light of the strobes under the roof: the whole field, a row, a column or one.
 */
export const setStrobesCommand = Command.make(
  'set-strobes',
  {
    color: colourFlag('color', 'The plates’ colour; the bar is white'),
    column: schemaFlag(Primitive.Int, 'column', StrobeColumn).pipe(Flag.optional, Flag.withDescription('The eight strobes of a column, 0 to 6 from the audience’s left')),
    density: schemaFlag(Primitive.Finite, 'density', SparkleDensity).pipe(Flag.optional, Flag.withDescription('The share of the field a sparkle lights at once, 0 to 0.05')),
    flashSeconds: schemaFlag(Primitive.Finite, 'flash-seconds', FlashSeconds).pipe(Flag.withMetavar('seconds'), Flag.optional, Flag.withDescription('How long a flash holds its full light, 0.007 to 0.65 seconds')),
    index: schemaFlag(Primitive.Int, 'index', StrobeIndex).pipe(Flag.optional, Flag.withDescription('The one strobe, 0 to 55: row by row from the stage, each row from the audience’s left')),
    intensity: schemaFlag(Primitive.Finite, 'intensity', Level).pipe(Flag.optional, Flag.withDescription('The white bar’s dimmer, 0 (dark) to 1 (full); the light goes by its square')),
    mode: wordFlag('mode', StrobeMode.literals).pipe(Flag.optional, Flag.withDescription('What it does with its light; giving it starts the flashes now')),
    plates: schemaFlag(Primitive.Finite, 'plates', Level).pipe(Flag.optional, Flag.withDescription('The dimmer of the two plates of colour beside the bar, 0 to 1')),
    rate: schemaFlag(Primitive.Finite, 'rate', FlashRate).pipe(Flag.optional, Flag.withDescription('How often it flashes, 0 (once) to 3 flashes a second')),
    row: schemaFlag(Primitive.Int, 'row', StrobeRow).pipe(Flag.optional, Flag.withDescription('The seven strobes of a row, 0 at the stage to 7 at the back of the hall')),
    segments: schemaFlag(Primitive.Int, 'segments', StrobeSegments).pipe(Flag.optional, Flag.withDescription('Which of the bar’s twelve segments are lit, bit j for segment j from the audience’s left, 0 to 4095 (all)')),
    spreadAcross: schemaFlag(Primitive.Finite, 'spread-across', ChaseSpread).pipe(
      Flag.withMetavar('beats'),
      Flag.optional,
      Flag.withDescription('How much later the last column flashes than the first, -4 to 4 beats: a chase to the audience’s right, under 0 to its left'),
    ),
    spreadAlong: schemaFlag(Primitive.Finite, 'spread-along', ChaseSpread).pipe(
      Flag.withMetavar('beats'),
      Flag.optional,
      Flag.withDescription('How much later the last row flashes than the first, -4 to 4 beats: a chase to the back of the hall, under 0 to the stage'),
    ),
    tailSeconds: schemaFlag(Primitive.Finite, 'tail-seconds', TailSeconds).pipe(Flag.withMetavar('seconds'), Flag.optional, Flag.withDescription('How long the light takes to die away after a flash, 0 to 1 seconds')),
    webSocket: webSocketFlag,
  },
  setStrobes,
).pipe(Command.withDescription('Program the strobes under the roof, the whole field where no row, column or index is given, until released (release --channel strobes)'));
