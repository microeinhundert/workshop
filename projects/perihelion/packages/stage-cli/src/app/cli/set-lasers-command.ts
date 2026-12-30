// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { GapColumn, LaserBank, type LaserEntry, LaserIndex, LaserParameters, LaserPattern } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { CHANNEL_HELP, channelColourFlag, channelFlag } from '#src/app/cli/channel-flag.ts';
import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { LASER_FLAGS, type SelectionFlags, selectionOf } from '#src/app/cli/selection-flags.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { fieldOf, type LaserTarget, type Programmed, requireLaserEntry } from '#src/features/remote/model/programmer-targets.ts';

/**
 * A laser projector's look as its flags give it, written as the client's parameters with only the fields given.
 */
const LaserLook = Schema.Struct({
  beams: given(LaserParameters.fields.beams.schema),
  color: given(LaserParameters.fields.color.schema),
  fill: given(LaserParameters.fields.fill.schema),
  height: given(LaserParameters.fields.height.schema),
  level: given(LaserParameters.fields.level.schema),
  pan: given(LaserParameters.fields.pan.schema),
  pattern: given(LaserPattern),
  phase: given(LaserParameters.fields.phase.schema),
  roll: given(LaserParameters.fields.roll.schema),
  tilt: given(LaserParameters.fields.tilt.schema),
  width: given(LaserParameters.fields.width.schema),
});

/**
 * Writes a laser projector's look as the client's parameters.
 */
const laserParameters = Schema.encodeEffect(LaserLook);

/**
 * Programs the look of the laser projectors the flags name.
 */
const setLasers = Effect.fn('setLasers')(function* ({ bank, gap, index, selection: rules, webSocket, ...look }: ConnectionFlags & LaserTarget & SelectionFlags & typeof LaserLook.Type) {
  const parameters = yield* laserParameters(look).pipe(Effect.orDie);

  const target = {
    bank,
    gap,
    index,
  };

  const selection = yield* selectionOf(rules);

  const programmed: Programmed<LaserEntry> = {
    parameters,
    ...fieldOf('selection', selection),
  };

  const entry = yield* Effect.fromResult(requireLaserEntry(target, programmed));

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setLasers({
      lasers: [entry],
    });
  });
  yield* Console.log('programmed the lasers');
});

/**
 * `remote set-lasers`: programs the look of one laser projector, a bank or a gap column.
 */
export const setLasersCommand = Command.make(
  'set-lasers',
  {
    bank: wordFlag('bank', LaserBank.literals).pipe(Flag.optional, Flag.withDescription('Every projector of a bank: the low pair, the wing pair, the upper pair or the gap columns’ twenty')),
    beams: channelFlag(Primitive.Int, 'beams', LaserParameters.fields.beams.schema).pipe(Flag.withDescription('How many separate beams the figure is drawn as, 1 to 48; 0 scans it whole, a sheet or a tunnel')),
    color: channelColourFlag('color', LaserParameters.fields.color.schema).pipe(Flag.withDescription('The colour, linear red,green,blue each 0 to 1, such as 1,0.1,0.05, or the name of the preset it follows, such as Accent')),
    fill: channelFlag(Primitive.Finite, 'fill', LaserParameters.fields.fill.schema).pipe(Flag.withDescription('The share of the figure lit at once, 0 to 1; under 1 a lit stretch runs along it with --phase')),
    gap: schemaFlag(Primitive.Int, 'gap', GapColumn).pipe(Flag.optional, Flag.withDescription('The two projectors of a gap column, 0 to 9 from the audience’s left (with --bank, only gaps)')),
    height: channelFlag(Primitive.Finite, 'height', LaserParameters.fields.height.schema).pipe(Flag.withDescription('The figure’s height, 0 to 50 degrees; it bends a line into a wave')),
    index: schemaFlag(Primitive.Int, 'index', LaserIndex).pipe(Flag.optional, Flag.withDescription('The one projector, 0 to 25: the low pair, the wing pair, the upper pair, each left first, then the gap columns’ from the left, lower first')),
    level: channelFlag(Primitive.Finite, 'level', LaserParameters.fields.level.schema).pipe(Flag.withDescription('The output, 0 to 1')),
    pan: channelFlag(Primitive.Finite, 'pan', LaserParameters.fields.pan.schema).pipe(Flag.withDescription('Where the figure’s centre lies across the scan field, -25 to 25 degrees off the projector’s axis; positive to the audience’s right')),
    pattern: wordFlag('pattern', LaserPattern.literals).pipe(Flag.optional, Flag.withDescription('The figure it draws')),
    phase: channelFlag(Primitive.Finite, 'phase', LaserParameters.fields.phase.schema).pipe(Flag.withDescription('The figure’s movement, degrees, a turn is 360')),
    roll: channelFlag(Primitive.Finite, 'roll', LaserParameters.fields.roll.schema).pipe(Flag.withDescription('The figure’s turn about its centre, degrees; positive raises its end on the audience’s right')),
    selection: LASER_FLAGS,
    tilt: channelFlag(Primitive.Finite, 'tilt', LaserParameters.fields.tilt.schema).pipe(Flag.withDescription('Where the figure’s centre lies up the scan field, -25 to 25 degrees off the projector’s axis; positive up')),
    webSocket: webSocketFlag,
    width: channelFlag(Primitive.Finite, 'width', LaserParameters.fields.width.schema).pipe(Flag.withDescription('The figure’s width, 0 to 50 degrees')),
  },
  setLasers,
).pipe(Command.withDescription(`Program the look of a laser projector, a bank or a gap column until released (release --channel lasers). ${CHANNEL_HELP}`));
