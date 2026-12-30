// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Level, LineMetres, PatternMetres, PixelLineIndex, PixelLineSource, RunnerSpacing, RunnerSpeed, StageColour } from '@microeinhundert/perihelion-remote-control';
import { Effect, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { colourFlag } from '#src/app/cli/colour-flag.ts';
import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { printProgrammed } from '#src/app/cli/remote-output.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { type PixelLineTarget, requirePixelLineEntry } from '#src/features/remote/model/programmer-targets.ts';

/**
 * What a stretch of a pixel line shows as its flags give it,
 * written as the client's parameters with only the fields given.
 */
const PixelLineLook = Schema.Struct({
  color: given(StageColour),
  length: given(PatternMetres),
  level: given(Level),
  secondColor: given(StageColour),
  source: given(PixelLineSource),
  spacing: given(RunnerSpacing),
  speed: given(RunnerSpeed),
  tail: given(Level),
});

/**
 * Writes what a stretch shows as the client's parameters.
 */
const pixelLineParameters = Schema.encodeEffect(PixelLineLook);

/**
 * Programs what the pixel lines show on the stretch the flags name.
 */
const setPixelLines = Effect.fn('setPixelLines')(function* ({ from, line, to, webSocket, ...look }: ConnectionFlags & PixelLineTarget & typeof PixelLineLook.Type) {
  const parameters = yield* pixelLineParameters(look).pipe(Effect.orDie);

  const target = {
    from,
    line,
    to,
  };

  const entry = yield* Effect.fromResult(requirePixelLineEntry(target, parameters));

  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setPixelLines({
      lines: [entry],
    });
  });

  yield* printProgrammed('pixel lines', answer);
});

/**
 * `remote set-pixel-lines`: programs the pixel lines under the roof: all of them or one, whole or a stretch.
 */
export const setPixelLinesCommand = Command.make(
  'set-pixel-lines',
  {
    color: colourFlag('color', 'Its colour, and the colour of a runner and of a wave’s crests'),
    from: schemaFlag(Primitive.Finite, 'from', LineMetres).pipe(Flag.withMetavar('metres'), Flag.optional, Flag.withDescription('Where the stretch begins, 0 to 87 metres from the lines’ end over the stage; there where it is not given')),
    length: schemaFlag(Primitive.Finite, 'length', PatternMetres).pipe(Flag.withMetavar('metres'), Flag.optional, Flag.withDescription('How long a runner is, or a wave from crest to crest, 0.1 to 87 metres')),
    level: schemaFlag(Primitive.Finite, 'level', Level).pipe(Flag.optional, Flag.withDescription('How bright it is, 0 (dark) to 1 (the pixels’ full light)')),
    line: schemaFlag(Primitive.Int, 'line', PixelLineIndex).pipe(Flag.optional, Flag.withDescription('The one line, 0 to 6 from the audience’s left; every line where it is not given')),
    secondColor: colourFlag('second-color', 'The colour of a wave’s troughs and of what lies between two runners'),
    source: wordFlag('source', PixelLineSource.literals).pipe(Flag.optional, Flag.withDescription('What it draws; giving it starts the movement now')),
    spacing: schemaFlag(Primitive.Finite, 'spacing', RunnerSpacing).pipe(Flag.withMetavar('metres'), Flag.optional, Flag.withDescription('How far behind a runner the next one follows, 0 (one alone) to 87 metres')),
    speed: schemaFlag(Primitive.Finite, 'speed', RunnerSpeed).pipe(Flag.optional, Flag.withDescription('How fast it runs, -60 to 60 metres a second: to the back of the hall, under 0 to the stage')),
    tail: schemaFlag(Primitive.Finite, 'tail', Level).pipe(Flag.optional, Flag.withDescription('The share of a runner that fades out behind its head, 0 to 1')),
    to: schemaFlag(Primitive.Finite, 'to', LineMetres).pipe(Flag.withMetavar('metres'), Flag.optional, Flag.withDescription('Where the stretch ends, 0 to 87 metres from the same end; the back of the hall where it is not given')),
    webSocket: webSocketFlag,
  },
  setPixelLines,
).pipe(Command.withDescription('Program the pixel lines under the roof, all of them where no line is given, until released (release --channel pixel-lines)'));
