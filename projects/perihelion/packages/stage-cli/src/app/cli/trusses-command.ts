// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { FlownIndex, Level, RailIndex, TrussHeight, TrussTiltDegrees } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { requireTrussesCommand, type TrussTarget } from '#src/features/remote/model/programmer-targets.ts';

/**
 * Where a truss hangs as its flags give it, written as the client's parameters with only the fields given.
 */
const TrussPosition = Schema.Struct({
  height: given(TrussHeight),
  tilt: given(TrussTiltDegrees),
  travel: given(Level),
});

/**
 * Writes where a truss hangs as the client's parameters.
 */
const trussParameters = Schema.encodeEffect(TrussPosition);

/**
 * Programs where the truss the flags name hangs.
 */
const setTrusses = Effect.fn('setTrusses')(function* ({ flown, rail, webSocket, ...position }: ConnectionFlags & TrussTarget & typeof TrussPosition.Type) {
  const parameters = yield* trussParameters(position).pipe(Effect.orDie);

  const target = {
    flown,
    rail,
  };

  const command = yield* Effect.fromResult(requireTrussesCommand(target, parameters));

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setTrusses(command);
  });
  yield* Console.log('programmed the truss');
});

/**
 * `remote set-trusses`: programs where a Rail or a Flown batten hangs.
 */
export const setTrussesCommand = Command.make(
  'set-trusses',
  {
    flown: schemaFlag(Primitive.Int, 'flown', FlownIndex).pipe(Flag.optional, Flag.withDescription('The Flown batten over the audience to program, 0 to 19')),
    height: schemaFlag(Primitive.Finite, 'height', TrussHeight).pipe(Flag.optional, Flag.withDescription('The height of its centre above the hall floor, metres from 0 to 30')),
    rail: schemaFlag(Primitive.Int, 'rail', RailIndex).pipe(Flag.optional, Flag.withDescription('The Rail over the stage to program, 0 to 6 from the audience’s left')),
    tilt: schemaFlag(Primitive.Finite, 'tilt', TrussTiltDegrees).pipe(Flag.optional, Flag.withDescription('The tilt, degrees from -45 to 45; positive raises the end on the audience’s right')),
    travel: schemaFlag(Primitive.Finite, 'travel', Level).pipe(Flag.optional, Flag.withDescription('How far a Flown batten has come down, 0 (flown out) to 1 (low trim); a Rail takes none')),
    webSocket: webSocketFlag,
  },
  setTrusses,
).pipe(Command.withDescription('Program where a truss hangs, its Fixtures moving with it, until released (release --channel trusses)'));
