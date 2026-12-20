import { BeamDegrees, Degrees, FixtureGroup, FixtureId, FixtureIndex, FlownIndex, LaserCue, LaserIndex, LaserPattern, Level, LightColour, PanDegrees, RailIndex, TiltDegrees, TrussHeight, TrussTiltDegrees } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { colourFlag } from '#src/app/cli/colour-flag.ts';
import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { showCommand } from '#src/app/cli/show-command.ts';
import { type FixtureTarget, requireFixtureEntry, requireTrussesCommand, type TrussTarget } from '#src/shared/model/programmer-targets.ts';

/**
 * The channels of a moving head as its flags give them, each none where it is not given, written as the client's
 * parameters with only those given.
 */
const FixtureChannels = Schema.Struct({
  color: Schema.OptionFromOptionalKey(Schema.toType(LightColour)),
  dimmer: Schema.OptionFromOptionalKey(Schema.toType(Level)),
  pan: Schema.OptionFromOptionalKey(Schema.toType(PanDegrees)),
  shutter: Schema.OptionFromOptionalKey(Schema.toType(Level)),
  tilt: Schema.OptionFromOptionalKey(Schema.toType(TiltDegrees)),
  zoom: Schema.OptionFromOptionalKey(Schema.toType(BeamDegrees)),
});

/**
 * Where a truss hangs as its flags give it, written as the client's parameters with only the fields given.
 */
const TrussPosition = Schema.Struct({
  height: Schema.OptionFromOptionalKey(Schema.toType(TrussHeight)),
  tilt: Schema.OptionFromOptionalKey(Schema.toType(TrussTiltDegrees)),
  travel: Schema.OptionFromOptionalKey(Schema.toType(Level)),
});

/**
 * A laser projector's look as its flags give it, written as the client's parameters with only the fields given.
 */
const LaserLook = Schema.Struct({
  color: Schema.OptionFromOptionalKey(Schema.toType(LightColour)),
  cue: Schema.OptionFromOptionalKey(LaserCue),
  cueLevel: Schema.OptionFromOptionalKey(Schema.toType(Level)),
  cuePhase: Schema.OptionFromOptionalKey(Schema.toType(Degrees)),
  isCued: Schema.OptionFromOptionalKey(Schema.Boolean),
  level: Schema.OptionFromOptionalKey(Schema.toType(Level)),
  pattern: Schema.OptionFromOptionalKey(LaserPattern),
  phase: Schema.OptionFromOptionalKey(Schema.toType(Degrees)),
});

/**
 * Writes a moving head's channels as the client's parameters; values the flags already read always write.
 */
const fixtureParameters = Schema.encodeEffect(FixtureChannels);

/**
 * Writes where a truss hangs as the client's parameters.
 */
const trussParameters = Schema.encodeEffect(TrussPosition);

/**
 * Writes a laser projector's look as the client's parameters.
 */
const laserParameters = Schema.encodeEffect(LaserLook);

/**
 * Programs a moving head's channels on the Fixtures the flags name.
 */
const setFixtures = Effect.fn('setFixtures')(function* ({ group, id, index, webSocket, ...channels }: ConnectionFlags & FixtureTarget & typeof FixtureChannels.Type) {
  const parameters = yield* fixtureParameters(channels).pipe(Effect.orDie);

  const target = {
    group,
    id,
    index,
  };

  const entry = yield* Effect.fromResult(requireFixtureEntry(target, parameters));

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setFixtures({
      fixtures: [entry],
    });
  });
  yield* Console.log('programmed the Fixtures');
});

/**
 * `remote set-fixtures`: programs a moving head's channels on one Fixture, one of a group or a whole group.
 */
const setFixturesCommand = Command.make(
  'set-fixtures',
  {
    color: colourFlag('color', 'The colour'),
    dimmer: Flag.Finite('dimmer').pipe(Flag.withSchema(Level), Flag.optional, Flag.withDescription('The dimmer, 0 (dark) to 1 (full)')),
    group: Flag.Literals('group', FixtureGroup.literals).pipe(Flag.optional, Flag.withDescription('The group to program, all of it unless --index names one')),
    id: Flag.Int('id').pipe(Flag.withSchema(FixtureId), Flag.optional, Flag.withDescription('The one Fixture to program by its id, 0 to 383')),
    index: Flag.Int('index').pipe(Flag.withSchema(FixtureIndex), Flag.optional, Flag.withDescription('The Fixture of the --group to program, from 0')),
    pan: Flag.Finite('pan').pipe(Flag.withSchema(PanDegrees), Flag.optional, Flag.withDescription('The pan, degrees from -180 to 180; 0 faces the audience')),
    shutter: Flag.Finite('shutter').pipe(Flag.withSchema(Level), Flag.optional, Flag.withDescription('The shutter, 0 (closed) to 1 (open)')),
    tilt: Flag.Finite('tilt').pipe(Flag.withSchema(TiltDegrees), Flag.optional, Flag.withDescription('The tilt, degrees from 0 (straight out of the base) to 180; 90 is level')),
    webSocket: webSocketFlag,
    zoom: Flag.Finite('zoom').pipe(Flag.withSchema(BeamDegrees), Flag.optional, Flag.withDescription('The zoom, the beam’s full angle in degrees from 0 to 90')),
  },
  setFixtures,
).pipe(Command.withDescription('Program moving heads, which hold the values given until released (release --channel fixtures)'));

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
const setTrussesCommand = Command.make(
  'set-trusses',
  {
    flown: Flag.Int('flown').pipe(Flag.withSchema(FlownIndex), Flag.optional, Flag.withDescription('The Flown batten over the audience to program, 0 to 19')),
    height: Flag.Finite('height').pipe(Flag.withSchema(TrussHeight), Flag.optional, Flag.withDescription('The height of its centre above the hall floor, metres from 0 to 30')),
    rail: Flag.Int('rail').pipe(Flag.withSchema(RailIndex), Flag.optional, Flag.withDescription('The Rail over the stage to program, 0 to 6 from the audience’s left')),
    tilt: Flag.Finite('tilt').pipe(Flag.withSchema(TrussTiltDegrees), Flag.optional, Flag.withDescription('The tilt, degrees from -45 to 45; positive raises the end on the audience’s right')),
    travel: Flag.Finite('travel').pipe(Flag.withSchema(Level), Flag.optional, Flag.withDescription('How far a Flown batten has come down, 0 (flown out) to 1 (low trim); a Rail ignores it')),
    webSocket: webSocketFlag,
  },
  setTrusses,
).pipe(Command.withDescription('Program where a truss hangs, its Fixtures moving with it, until released (release --channel trusses)'));

/**
 * What `set-lasers` is given beside the look: the projector.
 */
interface LaserFlags extends ConnectionFlags {
  readonly index: typeof LaserIndex.Type;
}

/**
 * Programs the look of the laser projector the flags name.
 */
const setLasers = Effect.fn('setLasers')(function* ({ index, webSocket, ...look }: LaserFlags & typeof LaserLook.Type) {
  const parameters = yield* laserParameters(look).pipe(Effect.orDie);

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setLasers({
      lasers: [
        {
          index,
          parameters,
        },
      ],
    });
  });
  yield* Console.log(`programmed laser ${index}`);
});

/**
 * `remote set-lasers`: programs a laser projector's look.
 */
const setLasersCommand = Command.make(
  'set-lasers',
  {
    color: colourFlag('color', 'The colour'),
    cue: Flag.Literals('cue', LaserCue.literals).pipe(Flag.optional, Flag.withDescription('The answer Cue’s laser look')),
    cueLevel: Flag.Finite('cue-level').pipe(Flag.withSchema(Level), Flag.optional, Flag.withDescription('How far the Cue’s look has taken over the beams, 0 to 1')),
    cuePhase: Flag.Finite('cue-phase').pipe(Flag.withSchema(Degrees), Flag.optional, Flag.withDescription('The Cue look’s movement, degrees')),
    index: Flag.Int('index').pipe(Flag.withSchema(LaserIndex), Flag.withDescription('The projector, 0 to 5: the low pair, the wing pair, the upper pair, each left first')),
    isCued: Flag.Boolean('cued').pipe(Flag.optional, Flag.withDescription('Whether the answer Cue’s look runs on it (--no-cued: not)')),
    level: Flag.Finite('level').pipe(Flag.withSchema(Level), Flag.optional, Flag.withDescription('The output, 0 to 1')),
    pattern: Flag.Literals('pattern', LaserPattern.literals).pipe(Flag.optional, Flag.withDescription('The fan it draws')),
    phase: Flag.Finite('phase').pipe(Flag.withSchema(Degrees), Flag.optional, Flag.withDescription('The pattern’s movement, degrees')),
    webSocket: webSocketFlag,
  },
  setLasers,
).pipe(Command.withDescription('Program a laser projector’s look until released (release --channel lasers)'));

/**
 * The commands of the programmer: the show's state, the Fixtures, the trusses and the lasers.
 */
export const programmerCommands = [showCommand, setFixturesCommand, setTrussesCommand, setLasersCommand];
